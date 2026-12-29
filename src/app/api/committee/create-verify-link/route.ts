import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  canAccessProvince,
  isRegistryManagerProfile,
  requireAuthenticatedUser,
} from '@/lib/serverAuthGuard';
import { isTerminatedCenterRecord } from '@/config/centerStandards';
import { isSuperAdminProfile } from '@/types/domain';
import { recordRegistryAudit } from '@/lib/registryAudit';

const DEFAULT_VERIFY_TOKEN_TTL_MINUTES = 1440; // 24 ชั่วโมง (ปรับได้ในหน้าตั้งค่าผู้ดูแลระบบสูงสุด)
const normCode = (s?: string | null) => String(s || '').trim().replace(/\s+/g, '').toLowerCase();

/**
 * สร้างลิงก์แบบใช้ครั้งเดียวพร้อมวันหมดอายุ 7 วัน ให้คณะทำงานยืนยันข้อมูลและเปิดใช้งานบัญชี
 * อนุญาตเฉพาะ:
 * 1) เจ้าหน้าที่กลุ่มงานสนับสนุนศูนย์ฯ / ผู้ดูแลระบบสูงสุด (ตามขอบเขตจังหวัด)
 * 2) ประธานคณะทำงานหรือบัญชีหลักของศูนย์เดียวกับคณะทำงานเป้าหมายเท่านั้น
 */
export async function POST(req: Request) {
  try {
    const auth = await requireAuthenticatedUser(req);
    if ('response' in auth) return auth.response;
    const { admin, user, profile } = auth;

    const { committeeId } = await req.json();
    if (!committeeId) {
      return NextResponse.json({ error: 'ไม่พบรหัสคณะทำงาน' }, { status: 400 });
    }

    const { data: targetMember } = await admin
      .from('mediation_center_committees')
      .select('id, center_id, legacy_center_key, province, title, first_name, last_name, term_status')
      .eq('id', committeeId)
      .or('term_status.is.null,term_status.neq.deleted')
      .maybeSingle();

    if (!targetMember) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลคณะทำงานในระบบ' }, { status: 404 });
    }
    if (targetMember.term_status === 'expired') {
      return NextResponse.json(
        { error: 'คณะทำงานรายนี้พ้นวาระแล้ว ไม่สามารถสร้างลิงก์ยืนยันตัวตนได้' },
        { status: 409 }
      );
    }

    let targetCenterCode = '';
    let targetProvince = targetMember.province || '';
    if (targetMember.center_id) {
      const { data: cRow } = await admin
        .from('mediation_centers')
        .select('center_code, province, status, termination_order_no')
        .eq('id', targetMember.center_id)
        .maybeSingle();
      if (cRow) {
        if (isTerminatedCenterRecord(cRow) && !isSuperAdminProfile(profile as any)) {
          return NextResponse.json(
            { error: 'ศูนย์นี้มีคำสั่งยุติการดำเนินการแล้ว ไม่สามารถสร้างลิงก์ยืนยันตัวตนได้' },
            { status: 403 }
          );
        }
        targetCenterCode = cRow.center_code || '';
        targetProvince = cRow.province || targetProvince;
      }
    }

    const isStaffAllowed =
      (isRegistryManagerProfile(profile) || profile.role === 'subadmin') &&
      canAccessProvince(profile, targetProvince);

    let isCenterLeaderAllowed = false;
    if (!isStaffAllowed && profile.role === 'user') {
      const myCodes = [profile.center_code, profile.unit_code].map(normCode).filter(Boolean);
      const targetNorm = normCode(targetCenterCode);
      const targetKey = String(targetMember.legacy_center_key || '').trim();
      const myKey = String(profile.legacy_center_key || '').trim();
      const sameCenter =
        (Boolean(targetNorm) && myCodes.includes(targetNorm)) ||
        (Boolean(targetKey) && Boolean(myKey) && myKey === targetKey);

      if (sameCenter) {
        const { data: myComms } = await admin
          .from('mediation_center_committees')
          .select('committee_role, term_status')
          .eq('auth_user_id', user.id)
          .or('term_status.is.null,term_status.neq.deleted')
          .limit(5);

        const activeComms = (myComms || []).filter((r) => r.term_status !== 'expired');
        const isPresident =
          activeComms.length === 0 ||
          activeComms.some(
            (r) =>
              String(r.committee_role || '').includes('ประธาน') &&
              !String(r.committee_role || '').includes('รองประธาน')
          );
        isCenterLeaderAllowed = isPresident;
      }
    }

    if (!isStaffAllowed && !isCenterLeaderAllowed) {
      return NextResponse.json(
        { error: 'ไม่มีสิทธิ์สร้างลิงก์ยืนยันตัวตนให้คณะทำงานรายนี้' },
        { status: 403 }
      );
    }

    const { data: cfg } = await admin
      .from('mediation_registry_settings')
      .select('verify_link_ttl_minutes')
      .eq('id', 1)
      .maybeSingle();
    const rawTtl = Number(cfg?.verify_link_ttl_minutes) || DEFAULT_VERIFY_TOKEN_TTL_MINUTES;
    const ttlMinutes = Math.min(43200, Math.max(5, Math.round(rawTtl)));

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();

    const { error } = await admin
      .from('mediation_center_committees')
      .update({
        verify_token: token,
        verify_token_used_at: null,
        verify_token_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetMember.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const fullName = `${targetMember.title || ''}${targetMember.first_name || ''} ${targetMember.last_name || ''}`.trim();
    await recordRegistryAudit(admin, profile, {
      action: 'verify_link_create',
      entityType: 'account',
      entityId: targetMember.id,
      centerId: targetMember.center_id,
      centerCode: targetCenterCode || null,
      province: targetProvince || null,
      summary: `ออกลิงก์ยืนยันตัวตนให้คณะทำงาน: ${fullName || targetMember.id}`,
      metadata: { expires_at: expiresAt, ttl_minutes: ttlMinutes },
    });

    return NextResponse.json({ ok: true, token, expiresAt, ttlMinutes, path: `/verify-committee/${token}` });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'สร้างลิงก์ไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
