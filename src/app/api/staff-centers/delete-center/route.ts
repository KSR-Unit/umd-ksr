import { NextRequest, NextResponse } from 'next/server';
import { isPendingCenterStatus, isReadyCenterStatus } from '@/config/centerStandards';
import { canAccessProvince, requireRegistryStaff, sanitizePostgrestTerm } from '@/lib/serverAuthGuard';
import { recordRegistryAudit } from '@/lib/registryAudit';

/**
 * ลบคำร้องตั้งศูนย์ที่ยังไม่ขึ้นทะเบียนแบบครบทุกตารางที่เชื่อมโยง (Cascade)
 * และล้างรายชื่อคณะทำงานทั้งชุดในขั้นตอนย้อนกลับ (Reverse-Stage Safety):
 * - ห้ามลบศูนย์ที่ขึ้นทะเบียนแล้วหรือยุติแล้วเด็ดขาด
 * - กลุ่ม A (ยังไม่ผ่านตรวจคณะทำงาน และยังไม่มีผลประเมินตั้งศูนย์): ลบยกชุดออกหมดทุกตารางได้ทันที
 * - กลุ่ม B (ผ่านตรวจคณะทำงานแล้ว / มีผลประเมิน / อยู่แท็บ 2 รอออกประกาศ):
 *   บังคับย้อนขั้น: 1) นำออกจากชุดเสนอลงนาม -> 2) ลบผลประเมินตั้งศูนย์ -> 3) ลบคณะทำงานออกทั้งหมด -> 4) ลบตัวศูนย์
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      action?: 'delete_center' | 'clear_committees';
      centerId?: string;
    };

    if (!body.centerId || !body.action) {
      return NextResponse.json({ error: 'ระบุคำสั่งหรือรหัสศูนย์ไม่ครบถ้วน' }, { status: 400 });
    }

    const { data: center, error: cErr } = await admin
      .from('mediation_centers')
      .select(
        'id, center_code, name, province, status, legacy_rowkey, order_no, termination_order_no, committee_verified_at, has_qualification, has_score, is_score_passed, draft_registration_batch_id'
      )
      .eq('id', body.centerId)
      .single();

    if (cErr || !center) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์ในระบบ' }, { status: 404 });
    }
    if (!canAccessProvince(profile, center.province)) {
      return NextResponse.json({ error: 'ดำเนินการได้เฉพาะศูนย์ในจังหวัดที่รับผิดชอบเท่านั้น' }, { status: 403 });
    }

    const hasRealTermination =
      Boolean(center.termination_order_no?.trim()) && !String(center.termination_order_no).trim().startsWith('-');
    const isUnregistered =
      !hasRealTermination &&
      center.status !== 'ยุติ' &&
      (isPendingCenterStatus(center.status) || isReadyCenterStatus(center.status));

    if (!isUnregistered) {
      return NextResponse.json(
        { error: 'ศูนย์ที่ขึ้นทะเบียนแล้วหรือยุติแล้วไม่สามารถลบถาวรได้ (กรุณาใช้กระบวนการยุบ/ยกเลิกศูนย์)' },
        { status: 403 }
      );
    }

    // ตรวจว่าอยู่ในตะกร้าชุดเสนอลงนาม (draft / submitted) หรือไม่
    if (center.draft_registration_batch_id) {
      const { data: openBatch } = await admin
        .from('mediation_order_batches')
        .select('id, title, batch_status')
        .eq('id', center.draft_registration_batch_id)
        .in('batch_status', ['draft', 'submitted'])
        .maybeSingle();
      if (openBatch) {
        return NextResponse.json(
          { error: `ศูนย์นี้อยู่ในชุดเสนอลงนาม "${openBatch.title}" กรุณานำออกจากชุดก่อนดำเนินการย้อนขั้น` },
          { status: 409 }
        );
      }
    }

    const rowkey = sanitizePostgrestTerm(center.legacy_rowkey) || '__none__';
    const safeCode = sanitizePostgrestTerm(center.center_code) || '__none__';

    const [{ count: estAssessCount }, { count: activeCommCount }] = await Promise.all([
      admin
        .from('mediation_center_assessments')
        .select('id', { count: 'exact', head: true })
        .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey},center_code.eq.${safeCode}`),
      admin
        .from('mediation_center_committees')
        .select('id', { count: 'exact', head: true })
        .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey}`)
        .neq('term_status', 'deleted'),
    ]);

    const assessmentsCount = estAssessCount || 0;
    const committeesCount = activeCommCount || 0;
    const nowIso = new Date().toISOString();

    if (body.action === 'clear_committees') {
      if (assessmentsCount > 0) {
        return NextResponse.json(
          { error: `ต้องลบผลคะแนนประเมินตั้งศูนย์ออกก่อน (เหลือ ${assessmentsCount.toLocaleString('th-TH')} รายการ) จึงจะล้างรายชื่อคณะทำงานได้` },
          { status: 409 }
        );
      }

      const { error: delCommErr } = await admin
        .from('mediation_center_committees')
        .delete()
        .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey}`);
      if (delCommErr) throw delCommErr;

      await admin
        .from('mediation_centers')
        .update({
          committee_verified_at: null,
          has_qualification: false,
          status: 'รอตรวจตั้ง',
          draft_registration_batch_id: null,
          updated_at: nowIso,
        })
        .eq('id', center.id);

      await recordRegistryAudit(admin, profile, {
        action: 'clear_center_committees',
        entityType: 'committee',
        entityId: center.id,
        centerId: center.id,
        centerCode: center.center_code,
        province: center.province,
        summary: `ล้างรายชื่อคณะทำงานทั้งชุดของคำร้อง ${center.center_code} จำนวน ${committeesCount.toLocaleString('th-TH')} คน (ย้อนขั้นก่อนลบศูนย์)`,
        metadata: { cleared_committees: committeesCount },
      });

      return NextResponse.json({
        ok: true,
        summary: `ล้างรายชื่อคณะทำงานทั้งชุด (${committeesCount.toLocaleString('th-TH')} คน) เรียบร้อยแล้ว ขณะนี้สามารถลบคำร้องตั้งศูนย์ได้`,
      });
    }

    if (body.action === 'delete_center') {
      const isGroupB =
        Boolean(center.committee_verified_at) ||
        Boolean(center.has_score) ||
        Boolean(center.is_score_passed) ||
        isReadyCenterStatus(center.status) ||
        assessmentsCount > 0;

      if (assessmentsCount > 0) {
        return NextResponse.json(
          { error: `ต้องย้อนขั้นลบผลคะแนนประเมินตั้งศูนย์ออกก่อน (เหลือ ${assessmentsCount.toLocaleString('th-TH')} รายการ)` },
          { status: 409 }
        );
      }
      if (isGroupB && committeesCount > 0) {
        return NextResponse.json(
          { error: `ศูนย์นี้ผ่านการตรวจคณะทำงานแล้ว ต้องลบหรือล้างรายชื่อคณะทำงานออกก่อน (เหลือ ${committeesCount.toLocaleString('th-TH')} คน) จึงจะลบศูนย์ได้` },
          { status: 409 }
        );
      }

      // บันทึกประวัติ Audit Log ก่อนลบเพื่อคงหลักฐานทางราชการ
      await recordRegistryAudit(admin, profile, {
        action: 'delete_unregistered_center',
        entityType: 'center',
        entityId: center.id,
        centerId: center.id,
        centerCode: center.center_code,
        province: center.province,
        summary: `ลบคำร้องตั้งศูนย์ที่ยังไม่ขึ้นทะเบียน ${center.center_code} (${center.name}) พร้อมข้อมูลที่ผูกทั้งหมด (คณะทำงาน ${committeesCount} คน)`,
        metadata: {
          center_code: center.center_code,
          name: center.name,
          status_before_delete: center.status,
          deleted_committees: committeesCount,
          deleted_assessments: assessmentsCount,
        },
      });

      // ลบข้อมูลที่เชื่อมโยงทุกตารางแบบครบวงจรไม่ให้เหลือข้อมูลร้าง
      await admin
        .from('mediation_center_committees')
        .delete()
        .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey}`);
      await admin
        .from('mediation_center_assessments')
        .delete()
        .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey},center_code.eq.${safeCode}`);
      await admin.from('mediation_center_orders').delete().eq('center_id', center.id);

      // ลบบัญชีผู้ใช้งานที่อาจผูกค้างอยู่กับคำร้องที่ยังไม่ขึ้นทะเบียน (ถ้ามี)
      const { data: orphanProfiles } = await admin
        .from('app_user_profiles')
        .select('id')
        .eq('role', 'user')
        .or(`center_code.eq.${safeCode},unit_code.eq.${safeCode},legacy_center_key.eq.${rowkey}`);
      for (const op of orphanProfiles || []) {
        await admin.from('app_user_profiles').delete().eq('id', op.id);
        await admin.auth.admin.deleteUser(op.id).catch(() => {});
      }

      const { error: delCenterErr } = await admin.from('mediation_centers').delete().eq('id', center.id);
      if (delCenterErr) throw delCenterErr;

      return NextResponse.json({
        ok: true,
        summary: `ลบคำร้องตั้งศูนย์ ${center.center_code} พร้อมข้อมูลที่เชื่อมโยงทั้งหมดเรียบร้อยแล้ว`,
      });
    }

    return NextResponse.json({ error: 'ไม่รองรับคำสั่งนี้' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ลบข้อมูลคำร้องไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
