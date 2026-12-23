import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sanitizePostgrestTerm } from '@/lib/serverAuthGuard';

export interface CenterRecordForAccount {
  id: string;
  center_code: string;
  name: string | null;
  center_type_current?: string | null;
  province: string | null;
  district: string | null;
  subdistrict: string | null;
  phone: string | null;
  legacy_rowkey: string | null;
}

function generateInitialPassword(): string {
  return `Ksr@${crypto.randomInt(100000, 999999)}`;
}

export async function findLinkedProfile(admin: SupabaseClient, center: CenterRecordForAccount) {
  const safeCode = sanitizePostgrestTerm(center.center_code);
  const filters = [`center_code.eq.${safeCode}`, `unit_code.eq.${safeCode}`];
  if (center.legacy_rowkey) {
    filters.push(`legacy_center_key.eq.${sanitizePostgrestTerm(center.legacy_rowkey)}`);
  }
  const { data } = await admin
    .from('app_user_profiles')
    .select('id, unit_code, email, status, phone')
    .not('unit_code', 'like', 'CM-%')
    .or(filters.join(','))
    .limit(1)
    .maybeSingle();
  return data;
}

/**
 * สร้างบัญชีศูนย์ตามโปรเซสของระบบเว็บโดยตรง (ไม่สร้างรหัส U-xxxx แบบ Google Sheets อีกต่อไป)
 * ใช้รหัสศูนย์จริงและผูกเข้ากับประธานคณะทำงานใน mediation_center_committees อัตโนมัติ
 * เพื่อให้เข้าสู่ระบบด้วยเลขบัตร 13 หลัก หรือเบอร์มือถือ 10 หลักได้ทันที
 */
export async function provisionSingleCenterAccount(
  admin: SupabaseClient,
  center: CenterRecordForAccount
) {
  const existing = await findLinkedProfile(admin, center);
  if (existing) {
    const { data: authData } = await admin.auth.admin.getUserById(existing.id);
    if (authData?.user) {
      return { alreadyExists: true, account: existing };
    }
    await admin.from('app_user_profiles').delete().eq('id', existing.id);
  }

  const unitCode = center.center_code.trim();
  const shortId = center.id.replace(/-/g, '').slice(0, 8).toLowerCase();
  const email = `center-${shortId}@umd.ksr.local`;
  const initialPassword = generateInitialPassword();

  const { data: createdAuth, error: createErr } = await admin.auth.admin.createUser({
    email,
    password: initialPassword,
    email_confirm: true,
    user_metadata: { full_name: center.name || unitCode, unit_code: unitCode, role: 'user' },
  });
  if (createErr || !createdAuth?.user) {
    throw new Error(createErr?.message || 'สร้างบัญชี Auth ไม่สำเร็จ');
  }

  const { error: profErr } = await admin.from('app_user_profiles').insert([
    {
      id: createdAuth.user.id,
      unit_code: unitCode,
      email,
      role: 'user',
      status: 'เปิด',
      name: center.name || unitCode,
      province: center.province || '',
      district: center.district || '',
      subdistrict: center.subdistrict || '',
      phone: center.phone || '',
      center_code: unitCode,
      legacy_center_key: center.legacy_rowkey || null,
    },
  ]);

  if (profErr) {
    await admin.auth.admin.deleteUser(createdAuth.user.id).catch(() => {});
    throw profErr;
  }

  // ผูกบัญชีเข้ากับประธานคณะทำงานของศูนย์ (ถ้ามี) เพื่อให้ล็อกอินด้วยเลขบัตร 13 หลัก / เบอร์มือถือได้ทันที
  const { data: president } = await admin
    .from('mediation_center_committees')
    .select('id')
    .eq('center_id', center.id)
    .neq('term_status', 'deleted')
    .neq('term_status', 'expired')
    .ilike('committee_role', '%ประธาน%')
    .not('committee_role', 'ilike', '%รอง%')
    .limit(1)
    .maybeSingle();

  if (president?.id) {
    await admin
      .from('mediation_center_committees')
      .update({ auth_user_id: createdAuth.user.id, updated_at: new Date().toISOString() })
      .eq('id', president.id)
      .is('auth_user_id', null);
  }

  return {
    alreadyExists: false,
    account: {
      id: createdAuth.user.id,
      unit_code: unitCode,
      email,
      status: 'เปิด',
      initialPassword,
    },
  };
}

export async function resetCenterAccountPassword(admin: SupabaseClient, center: CenterRecordForAccount) {
  const existing = await findLinkedProfile(admin, center);
  if (!existing) {
    throw new Error('ศูนย์นี้ยังไม่มีบัญชีเข้าใช้งาน กรุณากดสร้างบัญชีศูนย์ในระบบก่อน');
  }
  const initialPassword = generateInitialPassword();
  const { error } = await admin.auth.admin.updateUserById(existing.id, {
    password: initialPassword,
    email_confirm: true,
  });
  if (error) throw new Error(error.message || 'รีเซ็ตรหัสผ่านไม่สำเร็จ');

  return {
    id: existing.id,
    unit_code: existing.unit_code,
    email: existing.email,
    status: existing.status,
    initialPassword,
  };
}

export async function syncCenterProfileInfo(admin: SupabaseClient, center: CenterRecordForAccount) {
  const existing = await findLinkedProfile(admin, center);
  if (!existing) {
    throw new Error('ศูนย์นี้ยังไม่มีบัญชีเข้าใช้งาน');
  }
  const { error } = await admin
    .from('app_user_profiles')
    .update({
      name: center.name || center.center_code,
      province: center.province || '',
      district: center.district || '',
      subdistrict: center.subdistrict || '',
      phone: center.phone || '',
      center_code: center.center_code,
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id);
  if (error) throw error;
  return existing;
}
