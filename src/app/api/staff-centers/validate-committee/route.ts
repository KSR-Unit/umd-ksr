import { NextResponse } from 'next/server';
import { isCoreExecutiveRole, isExcludedFromQuota15 } from '@/config/centerStandards';
import { canAccessProvince, requireRegistryStaff } from '@/lib/serverAuthGuard';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

/**
 * ตรวจสอบกฎคณะทำงานก่อนบันทึก (เฉพาะเจ้าหน้าที่ทะเบียนศูนย์ที่มีสิทธิ์เท่านั้น):
 * 1) โควตาไม่เกินเพดานที่กำหนด (ค่าเริ่มต้น 15 คน ไม่นับที่ปรึกษา ผู้หมดวาระ และรายการที่ลบแล้ว)
 * 2) ตรวจสอบเลขบัตรประชาชน 13 หลักตามสูตรกรมการปกครอง
 * 3) 4 ตำแหน่งหลัก (ประธาน, รองประธาน, เหรัญญิก, เลขานุการ) เป็นได้แค่ศูนย์เดียว ห้ามซ้ำข้ามศูนย์
 */
export async function POST(req: Request) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const { centerId, legacyCenterKey, editingId, committeeRole, termStatus, citizenId } = await req.json();

    if (centerId) {
      const { data: targetCenter } = await admin
        .from('mediation_centers')
        .select('province')
        .eq('id', centerId)
        .maybeSingle();
      if (targetCenter && !canAccessProvince(profile, targetCenter.province)) {
        return NextResponse.json({ error: 'สามารถตรวจสอบได้เฉพาะศูนย์ในจังหวัดของตนเองเท่านั้น' }, { status: 403 });
      }
    }

    const cleanCid = String(citizenId || '').replace(/\D/g, '');
    if (cleanCid && !isValidThaiCitizenId(cleanCid)) {
      return NextResponse.json({ error: 'เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามสูตรตรวจสอบ' }, { status: 400 });
    }

    const { data: settingsRow } = await admin
      .from('mediation_registry_settings')
      .select('committee_quota')
      .eq('id', 1)
      .maybeSingle();
    const maxQuota = Number(settingsRow?.committee_quota) > 0 ? Number(settingsRow?.committee_quota) : 15;

    const isActiveInQuota = !isExcludedFromQuota15(committeeRole, termStatus);
    if (isActiveInQuota && (centerId || legacyCenterKey)) {
      let q = admin
        .from('mediation_center_committees')
        .select('id, committee_role, term_status')
        .neq('term_status', 'deleted');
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
      if (activeOthers.length >= maxQuota) {
        return NextResponse.json(
          { error: `ศูนย์นี้มีคณะทำงานครบโควตา ${maxQuota.toLocaleString('th-TH')} คนแล้ว (ไม่นับรวมที่ปรึกษา)` },
          { status: 409 }
        );
      }
    }

    if (cleanCid && termStatus !== 'expired' && termStatus !== 'deleted' && isCoreExecutiveRole(committeeRole)) {
      const { data: dupRoles } = await admin
        .from('mediation_center_committees')
        .select('id, center_id, legacy_center_key, committee_role, term_status')
        .eq('citizen_id', cleanCid)
        .neq('term_status', 'deleted')
        .limit(20);

      const conflict = (dupRoles || []).find((row: any) => {
        if (row.id === editingId) return false;
        if (row.term_status === 'expired' || row.term_status === 'deleted') return false;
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
            error: `บุคคลนี้ดำรงตำแหน่ง "${conflict.committee_role}" อยู่ที่ ${otherCenterName} แล้ว (4 ตำแหน่งหลักเป็นได้เพียงศูนย์เดียว แต่สามารถเพิ่มเป็น "คณะทำงาน" หรือ "ที่ปรึกษา" ได้)`,
          },
          { status: 409 }
        );
      }
    }

    return NextResponse.json({ ok: true, maxQuota });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ตรวจสอบข้อมูลคณะทำงานไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
