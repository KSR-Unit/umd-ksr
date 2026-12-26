import { NextRequest, NextResponse } from 'next/server';
import { canAccessProvince, requireRegistryStaff, sanitizePostgrestTerm } from '@/lib/serverAuthGuard';
import { isRealOrderNo, isTerminatedCenterRecord } from '@/config/centerStandards';
import { recordRegistryAudit } from '@/lib/registryAudit';
import type { PendingTerminationData } from '@/types/staffCenters';

function formatIsoToThaiDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'Asia/Bangkok' }).format(d);
}

/**
 * จัดการคิวคำสั่งยุบ / ยกเลิกศูนย์แบบกลุ่ม:
 * - stage: ส่งศูนย์เข้าคิวรอคำสั่งยุติ (ยังไม่ยุติจนกว่าจะลงนามคำสั่ง)
 * - unstage: นำศูนย์ออกจากคิวรอคำสั่งยุติ
 * - commit_batch: ลงนามบันทึกคำสั่งยุติหลายศูนย์พร้อมกัน ปิดบัญชีและปรับคณะทำงานพ้นวาระอัตโนมัติ
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      action?: 'stage' | 'unstage' | 'commit_batch';
      centerId?: string;
      centerIds?: string[];
      batchId?: string;
      reason?: string;
      terminationOrderNo?: string;
      terminationOrderYear?: string;
      terminationDateIso?: string;
      pdfUrl?: string;
      disableAccounts?: boolean;
      expireCommittees?: boolean;
    };

    const nowIso = new Date().toISOString();

    if (body.action === 'stage' || body.action === 'unstage') {
      if (!body.centerId) return NextResponse.json({ error: 'ไม่พบรหัสศูนย์' }, { status: 400 });
      const { data: center } = await admin
        .from('mediation_centers')
        .select('id, center_code, province, status, termination_order_no')
        .eq('id', body.centerId)
        .single();
      if (!center) return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์' }, { status: 404 });
      if (!canAccessProvince(profile, center.province)) {
        return NextResponse.json({ error: 'ดำเนินการได้เฉพาะศูนย์ในจังหวัดที่รับผิดชอบเท่านั้น' }, { status: 403 });
      }
      if (body.action === 'stage' && isTerminatedCenterRecord(center)) {
        return NextResponse.json({ error: 'ศูนย์นี้มีคำสั่งยุติการดำเนินการไปแล้ว' }, { status: 409 });
      }

      if (body.action === 'unstage') {
        await admin
          .from('mediation_centers')
          .update({
            has_pending_termination: false,
            pending_termination_data: null,
            draft_termination_batch_id: null,
            updated_at: nowIso,
          })
          .eq('id', center.id);
        return NextResponse.json({ ok: true, summary: `นำศูนย์ ${center.center_code} ออกจากคิวรอคำสั่งยุติแล้ว` });
      }

      const payload: PendingTerminationData = {
        reason: String(body.reason || '').trim() || 'ขอเสนอสั่งยุบ / ยกเลิกศูนย์ไกล่เกลี่ยฯ',
        disable_accounts: body.disableAccounts !== false,
        expire_committees: body.expireCommittees !== false,
        staged_at: nowIso,
        staged_by: profile.id,
        staged_by_name: profile.name || profile.unit_code || profile.email,
      };
      const { error } = await admin
        .from('mediation_centers')
        .update({ has_pending_termination: true, pending_termination_data: payload, updated_at: nowIso })
        .eq('id', center.id);
      if (error) throw error;
      return NextResponse.json({ ok: true, summary: `ส่งศูนย์ ${center.center_code} เข้าคิวรอคำสั่งยุติเป็นชุดแล้ว` });
    }

    if (body.action === 'commit_batch') {
      const centerIds = Array.isArray(body.centerIds) ? body.centerIds.filter(Boolean) : [];
      const orderNo = String(body.terminationOrderNo || '').trim();
      const orderYear = String(body.terminationOrderYear || '').replace(/\D/g, '').slice(0, 4);
      const signedDate = String(body.terminationDateIso || '').trim() || nowIso.slice(0, 10);
      const disableAccounts = body.disableAccounts !== false;
      const expireCommittees = body.expireCommittees !== false;

      if (centerIds.length === 0 || !isRealOrderNo(orderNo) || orderYear.length !== 4) {
        return NextResponse.json({ error: 'กรุณาเลือกศูนย์และระบุเลขคำสั่งยุติจริง (ไม่ใช่ 0 หรือค่าติดลบ) กับปี พ.ศ. 4 หลักให้ครบถ้วน' }, { status: 400 });
      }

      const { data: centers } = await admin
        .from('mediation_centers')
        .select('id, center_code, name, province, legacy_rowkey, pending_termination_data')
        .in('id', centerIds);

      if (!centers || centers.length === 0) {
        return NextResponse.json({ error: 'ไม่พบศูนย์ในชุดที่เลือก' }, { status: 404 });
      }

      const thaiDateLabel = formatIsoToThaiDate(signedDate);
      let totalDisabled = 0;
      let totalExpired = 0;

      for (const c of centers) {
        if (!canAccessProvince(profile, c.province)) {
          return NextResponse.json({ error: `ไม่มีสิทธิ์ออกคำสั่งข้ามจังหวัด (${c.province})` }, { status: 403 });
        }
        const staged = (c.pending_termination_data || {}) as PendingTerminationData;
        const reason = body.reason?.trim() || staged.reason || null;

        const { error: upErr } = await admin
          .from('mediation_centers')
          .update({
            status: 'ยุติ',
            termination_order_no: orderNo,
            termination_order_year: orderYear,
            termination_date: thaiDateLabel || signedDate,
            has_pending_termination: false,
            pending_termination_data: null,
            draft_termination_batch_id: null,
            has_pending_amendment: false,
            has_pending_extension: false,
            updated_at: nowIso,
          })
          .eq('id', c.id);
        if (upErr) throw upErr;

        if (disableAccounts) {
          const safeCode = sanitizePostgrestTerm(c.center_code) || '__none__';
          const rowkey = sanitizePostgrestTerm(c.legacy_rowkey) || '__none__';
          const { data: disabled } = await admin
            .from('app_user_profiles')
            .update({ status: 'ปิด', updated_at: nowIso })
            .eq('role', 'user')
            .or(`center_code.eq.${safeCode},unit_code.eq.${safeCode},legacy_center_key.eq.${rowkey}`)
            .select('id');
          totalDisabled += (disabled || []).length;

          const { data: cmRows } = await admin
            .from('mediation_center_committees')
            .select('auth_user_id')
            .eq('center_id', c.id)
            .not('auth_user_id', 'is', null);
          const linkedIds = Array.from(new Set((cmRows || []).map((r) => r.auth_user_id).filter(Boolean) as string[]));
          if (linkedIds.length > 0) {
            await admin
              .from('app_user_profiles')
              .update({ status: 'ปิด', updated_at: nowIso })
              .in('id', linkedIds)
              .eq('role', 'user');
          }
        }

        if (expireCommittees) {
          const { data: exp } = await admin
            .from('mediation_center_committees')
            .update({ term_status: 'expired', updated_at: nowIso })
            .eq('center_id', c.id)
            .neq('term_status', 'deleted')
            .neq('term_status', 'expired')
            .select('id');
          totalExpired += (exp || []).length;
        }

        await admin.from('mediation_center_orders').insert([
          {
            center_id: c.id,
            center_code: c.center_code,
            province: c.province,
            order_type: 'termination',
            order_no: orderNo,
            order_year: orderYear,
            signed_date: signedDate,
            reason,
            summary: `คำสั่งยุบ / ยกเลิกศูนย์ ที่ ${orderNo}/${orderYear}${reason ? ` (${reason})` : ''}`,
            pdf_url: body.pdfUrl?.trim() || null,
            affected_count: 1,
            created_by: profile.id,
            created_by_name: profile.name || profile.unit_code || profile.email,
          },
        ]);
      }

      if (body.batchId) {
        await admin
          .from('mediation_order_batches')
          .update({
            batch_status: 'signed',
            order_no: orderNo,
            order_year: orderYear,
            signed_date: signedDate,
            pdf_url: body.pdfUrl?.trim() || null,
            updated_at: nowIso,
          })
          .eq('id', body.batchId);
      }

      await recordRegistryAudit(admin, profile, {
        action: 'center_termination_batch',
        entityType: 'center',
        entityId: body.batchId || null,
        summary: `บันทึกคำสั่งยุบ/ยกเลิกศูนย์แบบกลุ่ม ที่ ${orderNo}/${orderYear} จำนวน ${centers.length} ศูนย์ (ปิดบัญชี ${totalDisabled}, พ้นวาระ ${totalExpired})`,
        metadata: { orderNo, orderYear, signedDate, centerCount: centers.length, totalDisabled, totalExpired },
      });

      return NextResponse.json({
        ok: true,
        summary: `บันทึกคำสั่งยุติ ที่ ${orderNo}/${orderYear} สำเร็จ ${centers.length.toLocaleString('th-TH')} ศูนย์ (ปิดบัญชี ${totalDisabled.toLocaleString('th-TH')} บัญชี)`,
      });
    }

    return NextResponse.json({ error: 'ไม่รองรับคำสั่งนี้' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ดำเนินการคำสั่งยุติศูนย์แบบกลุ่มไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
