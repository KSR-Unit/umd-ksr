import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isCoreExecutiveRole, isExcludedFromQuota15 } from '@/config/centerStandards';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

/**
 * ตรวจสอบกฎคณะทำงานก่อนบันทึก:
 * 1) โควตาไม่เกิน 15 คน (ไม่นับรวมที่ปรึกษาและผู้หมดวาระ)
 * 2) ตรวจสอบเลขบัตรประชาชน 13 หลัก
 * 3) 4 ตำแหน่งหลัก (ประธาน, รองประธาน, เหรัญญิก, เลขานุการ) เป็นได้แค่ศูนย์เดียว ห้ามซ้ำข้ามศูนย์
 */
export async function POST(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      return NextResponse.json({ error: 'Server config error' }, { status: 500 });
    }

    const { centerId, legacyCenterKey, editingId, committeeRole, termStatus, citizenId } = await req.json();
    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

    const cleanCid = String(citizenId || '').replace(/\D/g, '');
    if (cleanCid && !isValidThaiCitizenId(cleanCid)) {
      return NextResponse.json({ error: 'เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามสูตรตรวจสอบ' }, { status: 400 });
    }

    const isActiveInQuota = !isExcludedFromQuota15(committeeRole, termStatus);
    if (isActiveInQuota && (centerId || legacyCenterKey)) {
      let q = admin
        .from('mediation_center_committees')
        .select('id, committee_role, term_status');
      if (centerId && legacyCenterKey) {
        q = q.or(`center_id.eq.${centerId},legacy_center_key.eq.${legacyCenterKey}`);
      } else if (centerId) {
        q = q.eq('center_id', centerId);
      } else {
        q = q.eq('legacy_center_key', legacyCenterKey);
      }
      const { data: currentMembers } = await q;
      const activeOthers = (currentMembers || []).filter(
        (m: any) => m.id !== editingId && !isExcludedFromQuota15(m.committee_role, m.term_status)
      );
      if (activeOthers.length >= 15) {
        return NextResponse.json(
          { error: 'ศูนย์นี้มีคณะทำงานครบโควตา 15 คนแล้ว (ไม่นับรวมที่ปรึกษา)' },
          { status: 409 }
        );
      }
    }

    if (cleanCid && termStatus !== 'expired' && isCoreExecutiveRole(committeeRole)) {
      const { data: dupRoles } = await admin
        .from('mediation_center_committees')
        .select('id, center_id, legacy_center_key, committee_role, term_status')
        .eq('citizen_id', cleanCid)
        .limit(20);

      const conflict = (dupRoles || []).find((row: any) => {
        if (row.id === editingId) return false;
        if (row.term_status === 'expired') return false;
        if (!isCoreExecutiveRole(row.committee_role)) return false;
        const sameCenter =
          (centerId && row.center_id === centerId) ||
          (legacyCenterKey && row.legacy_center_key === legacyCenterKey);
        return !sameCenter;
      });

      if (conflict) {
        let otherCenterName = conflict.legacy_center_key || 'ศูนย์อื่น';
        if (conflict.center_id) {
          const { data: cRow } = await admin
            .from('mediation_centers')
            .select('name, center_code')
            .eq('id', conflict.center_id)
            .maybeSingle();
          if (cRow) otherCenterName = `${cRow.name} (${cRow.center_code})`;
        }
        return NextResponse.json(
          {
            error: `บุคคลนี้ดำรงตำแหน่ง "${conflict.committee_role}" อยู่ที่ ${otherCenterName} แล้ว (4 ตำแหน่งหลักเป็นได้เพียงศูนย์เดียว แต่สามารถเพิ่มเป็น "คณะทำงาน" ได้)`,
          },
          { status: 409 }
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ตรวจสอบข้อมูลคณะทำงานไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
