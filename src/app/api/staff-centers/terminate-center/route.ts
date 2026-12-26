import { NextRequest, NextResponse } from 'next/server';
import { isSuperAdminProfile } from '@/types/domain';
import { isRealOrderNo } from '@/config/centerStandards';
import { canAccessProvince, requireRegistryStaff, sanitizePostgrestTerm } from '@/lib/serverAuthGuard';
import { recordRegistryAudit } from '@/lib/registryAudit';

function formatIsoToThaiDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'Asia/Bangkok' }).format(d);
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      action?: 'terminate' | 'reactivate';
      centerId?: string;
      terminationOrderNo?: string;
      terminationOrderYear?: string;
      terminationDateIso?: string;
      reason?: string;
      pdfUrl?: string;
      disableAccounts?: boolean;
      expireCommittees?: boolean;
      reactivateReason?: string;
    };

    if (!body.centerId) {
      return NextResponse.json({ error: 'ไม่พบรหัสศูนย์' }, { status: 400 });
    }

    const { data: center } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, province, legacy_rowkey, status, order_no, order_year, notes')
      .eq('id', body.centerId)
      .single();

    if (!center) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์ในระบบ' }, { status: 404 });
    }
    if (!canAccessProvince(profile, center.province)) {
      return NextResponse.json({ error: 'สามารถดำเนินการได้เฉพาะศูนย์ในจังหวัดที่รับผิดชอบเท่านั้น' }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    const rowkey = sanitizePostgrestTerm(center.legacy_rowkey) || '__none__';
    const safeCode = sanitizePostgrestTerm(center.center_code) || '__none__';

    if (body.action === 'reactivate') {
      if (!isSuperAdminProfile(profile as any)) {
        return NextResponse.json(
          { error: 'เฉพาะผู้ดูแลระบบสูงสุดเท่านั้นที่สามารถยกเลิกคำสั่งยุติและเปิดศูนย์อีกครั้งได้' },
          { status: 403 }
        );
      }

      const restoredStatus =
        center.order_no && center.order_no.trim() && center.order_no.trim() !== '0'
          ? 'ขึ้นทะเบียนแล้ว'
          : 'รอตรวจตั้ง';

      const { error: revErr } = await admin
        .from('mediation_centers')
        .update({
          status: restoredStatus,
          termination_order_no: null,
          termination_order_year: null,
          termination_date: null,
          updated_at: nowIso,
        })
        .eq('id', center.id);
      if (revErr) throw revErr;

      // เปิดบัญชีหลักของศูนย์คืน
      await admin
        .from('app_user_profiles')
        .update({ status: 'เปิด', updated_at: nowIso })
        .eq('role', 'user')
        .not('unit_code', 'like', 'CM-%')
        .or(`center_code.eq.${safeCode},unit_code.eq.${safeCode},legacy_center_key.eq.${rowkey}`);

      const summary = `ยกเลิกคำสั่งยุติและเปิดดำเนินการศูนย์อีกครั้ง (${restoredStatus})${body.reactivateReason ? `: ${body.reactivateReason}` : ''}`;

      await admin.from('mediation_center_orders').insert([
        {
          center_id: center.id,
          center_code: center.center_code,
          province: center.province,
          order_type: 'reactivation',
          order_no: center.order_no || '-',
          order_year: center.order_year || String(new Date().getFullYear() + 543),
          signed_date: new Date().toISOString().slice(0, 10),
          reason: body.reactivateReason?.trim() || null,
          summary,
          created_by: profile.id,
          created_by_name: profile.name || profile.unit_code || profile.email,
        },
      ]);

      await recordRegistryAudit(admin, profile, {
        action: 'center_status_change',
        entityType: 'center',
        entityId: center.id,
        centerId: center.id,
        centerCode: center.center_code,
        province: center.province,
        summary,
        metadata: { restored_status: restoredStatus },
      });

      return NextResponse.json({ ok: true, restoredStatus });
    }

    // action === 'terminate'
    const termNo = String(body.terminationOrderNo || '').trim();
    const termYr = String(body.terminationOrderYear || '').replace(/\D/g, '').slice(0, 4);
    if (!isRealOrderNo(termNo) || termYr.length !== 4) {
      return NextResponse.json({ error: 'กรุณาระบุเลขที่คำสั่งยุติจริง (ไม่ใช่ 0 หรือค่าติดลบ) และปีคำสั่ง 4 หลัก' }, { status: 400 });
    }

    const termDateThai = formatIsoToThaiDate(body.terminationDateIso) || null;
    const reasonText = String(body.reason || '').trim();
    const nextNotes = reasonText
      ? [center.notes, `[ยุติศูนย์ คำสั่งที่ ${termNo}/${termYr}] ${reasonText}`].filter(Boolean).join('\n')
      : center.notes;

    const { error: termErr } = await admin
      .from('mediation_centers')
      .update({
        status: 'ยุติ',
        termination_order_no: termNo,
        termination_order_year: termYr,
        termination_date: termDateThai,
        notes: nextNotes,
        updated_at: nowIso,
      })
      .eq('id', center.id);
    if (termErr) throw termErr;

    // ดึงรายชื่อคณะทำงานในศูนย์เพื่อระงับบัญชีและปรับพ้นวาระ
    const { data: centerComms } = await admin
      .from('mediation_center_committees')
      .select('id, auth_user_id, term_status')
      .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey}`)
      .neq('term_status', 'deleted');

    const commIds = (centerComms || []).filter((c) => c.term_status !== 'expired').map((c) => c.id);
    const linkedAuthIds = (centerComms || [])
      .map((c) => c.auth_user_id)
      .filter((x): x is string => Boolean(x));

    let expiredCommitteesCount = 0;
    if (body.expireCommittees !== false && commIds.length > 0) {
      const { error: expErr } = await admin
        .from('mediation_center_committees')
        .update({ term_status: 'expired', updated_at: nowIso })
        .in('id', commIds);
      if (!expErr) expiredCommitteesCount = commIds.length;
    }

    let disabledAccountsCount = 0;
    if (body.disableAccounts !== false) {
      const { data: centerProfiles } = await admin
        .from('app_user_profiles')
        .select('id')
        .eq('role', 'user')
        .eq('status', 'เปิด')
        .or(`center_code.eq.${safeCode},unit_code.eq.${safeCode},legacy_center_key.eq.${rowkey}`);

      const allAccountIds = Array.from(
        new Set([...(centerProfiles || []).map((p) => p.id), ...linkedAuthIds])
      );

      if (allAccountIds.length > 0) {
        const { data: closedRows } = await admin
          .from('app_user_profiles')
          .update({ status: 'ปิด', updated_at: nowIso })
          .eq('role', 'user')
          .in('id', allAccountIds)
          .select('id');
        disabledAccountsCount = closedRows?.length || 0;
      }
    }

    const summary = `ยุติ/ยกเลิกศูนย์ คำสั่งที่ ${termNo}/${termYr}${reasonText ? ` (${reasonText})` : ''} • ระงับบัญชี ${disabledAccountsCount} บัญชี • ปรับพ้นวาระ ${expiredCommitteesCount} คน`;

    await admin.from('mediation_center_orders').insert([
      {
        center_id: center.id,
        center_code: center.center_code,
        province: center.province,
        order_type: 'termination',
        order_no: termNo,
        order_year: termYr,
        signed_date: body.terminationDateIso || null,
        reason: reasonText || null,
        summary,
        pdf_url: body.pdfUrl?.trim() || null,
        affected_count: disabledAccountsCount + expiredCommitteesCount,
        created_by: profile.id,
        created_by_name: profile.name || profile.unit_code || profile.email,
      },
    ]);

    await recordRegistryAudit(admin, profile, {
      action: 'center_terminate',
      entityType: 'center',
      entityId: center.id,
      centerId: center.id,
      centerCode: center.center_code,
      province: center.province,
      summary,
      metadata: {
        termination_order_no: termNo,
        termination_order_year: termYr,
        disabled_accounts: disabledAccountsCount,
        expired_committees: expiredCommitteesCount,
      },
    });

    return NextResponse.json({
      ok: true,
      disabledAccountsCount,
      expiredCommitteesCount,
      summary,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ดำเนินการยุติศูนย์ไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
