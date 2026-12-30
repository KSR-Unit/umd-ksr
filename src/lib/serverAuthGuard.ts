import { NextResponse } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export interface CallerProfile {
  id: string;
  unit_code: string;
  name: string | null;
  center_code: string | null;
  legacy_center_key: string | null;
  email: string;
  role: 'user' | 'subadmin' | 'admin';
  status: string;
  province: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  central_group: string | null;
  can_manage_registry: boolean;
}

export interface AuthGuardSuccess {
  admin: SupabaseClient;
  user: User;
  profile: CallerProfile;
}

export interface AuthGuardFailure {
  response: NextResponse;
}

export function normProvince(p?: string | null): string {
  return (p || '').trim().replace(/^(จังหวัด|จ\.|จ )/, '').replace(/[.\s]/g, '').toLowerCase();
}

export function isRegistryManagerProfile(profile: Pick<CallerProfile, 'role' | 'status' | 'central_group' | 'can_manage_registry'> | null | undefined): boolean {
  if (!profile || profile.status === 'ปิด') return false;
  return (
    profile.can_manage_registry === true ||
    (profile.role === 'admin' && !profile.central_group) ||
    String(profile.central_group || '').includes('กลุ่มงานสนับสนุนศูนย์')
  );
}

/**
 * สิทธิ์จัดการประกวดองค์กรต้นแบบ (อกตบ.) กลั่นกรองเบื้องต้น และบันทึกมติคณะอนุกรรมการ
 * เฉพาะผู้ดูแลระบบส่วนกลาง (Super Admin / กองส่งเสริมการระงับข้อพิพาท)
 * และกลุ่มงานพัฒนาและส่งเสริมระบบมาตรฐานการไกล่เกลี่ยข้อพิพาท เท่านั้น
 */
export function isAwardManagerProfile(
  profile: Pick<CallerProfile, 'role' | 'status' | 'central_group' | 'unit_code'> | null | undefined
): boolean {
  if (!profile || profile.status === 'ปิด' || profile.role !== 'admin') return false;
  const grp = String(profile.central_group || '').trim();
  return (
    !grp ||
    grp.includes('กองส่งเสริมการระงับข้อพิพาท') ||
    grp.includes('กลุ่มงานพัฒนา') ||
    grp.includes('พัฒนาระบบ') ||
    String(profile.unit_code || '').toUpperCase() === 'ADMIN'
  );
}

export function canAccessProvince(profile: Pick<CallerProfile, 'role' | 'province'>, targetProvince?: string | null): boolean {
  if (profile.role === 'admin') return true;
  if (!targetProvince) return true;
  return normProvince(profile.province) === normProvince(targetProvince);
}

export function sanitizePostgrestTerm(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/[,()"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractBearerToken(req: Request): string {
  const authHeader = req.headers.get('authorization') || '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

export async function requireAuthenticatedUser(req: Request): Promise<AuthGuardSuccess | AuthGuardFailure> {
  const token = extractBearerToken(req);
  if (!token) {
    return { response: NextResponse.json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' }, { status: 401 }) };
  }

  let admin: SupabaseClient;
  try {
    admin = getSupabaseAdmin();
  } catch {
    return { response: NextResponse.json({ error: 'ไม่พบการตั้งค่าเซิร์ฟเวอร์' }, { status: 500 }) };
  }

  const { data: userData, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !userData?.user) {
    return { response: NextResponse.json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }, { status: 401 }) };
  }

  const { data: profile } = await admin
    .from('app_user_profiles')
    .select('id, unit_code, name, center_code, legacy_center_key, email, role, status, province, phone, avatar_url, central_group, can_manage_registry')
    .eq('id', userData.user.id)
    .maybeSingle();

  if (!profile) {
    return { response: NextResponse.json({ error: 'ไม่พบข้อมูลบัญชีผู้ใช้งานในระบบ' }, { status: 403 }) };
  }
  if (profile.status === 'ปิด') {
    return { response: NextResponse.json({ error: 'บัญชีผู้ใช้งานถูกระงับการใช้งาน' }, { status: 403 }) };
  }

  return { admin, user: userData.user, profile: profile as CallerProfile };
}

export async function requireRegistryStaff(
  req: Request,
  opts?: { adminOnly?: boolean }
): Promise<AuthGuardSuccess | AuthGuardFailure> {
  const auth = await requireAuthenticatedUser(req);
  if ('response' in auth) return auth;

  if (!isRegistryManagerProfile(auth.profile)) {
    return {
      response: NextResponse.json(
        { error: 'เฉพาะเจ้าหน้าที่กลุ่มงานสนับสนุนศูนย์ฯ และผู้ดูแลระบบสูงสุดเท่านั้น' },
        { status: 403 }
      ),
    };
  }
  if (opts?.adminOnly && auth.profile.role !== 'admin') {
    return {
      response: NextResponse.json({ error: 'เฉพาะผู้ดูแลระบบส่วนกลางเท่านั้น' }, { status: 403 }),
    };
  }
  return auth;
}

export async function requireAwardManager(req: Request): Promise<AuthGuardSuccess | AuthGuardFailure> {
  const auth = await requireAuthenticatedUser(req);
  if ('response' in auth) return auth;

  if (!isAwardManagerProfile(auth.profile)) {
    return {
      response: NextResponse.json(
        { error: 'สงวนสิทธิ์เฉพาะผู้ดูแลระบบส่วนกลางและกลุ่มงานพัฒนาและส่งเสริมระบบมาตรฐานฯ เท่านั้น' },
        { status: 403 }
      ),
    };
  }
  return auth;
}
