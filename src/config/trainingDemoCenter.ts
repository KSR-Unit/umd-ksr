import type { SupabaseClient } from '@supabase/supabase-js';
import type { UserProfile } from '@/types/domain';
import { isTrainingEnv } from '@/utils/env';

export const TRAINING_DEMO_UNIT_CODE = 'ศกช.กท 000000';
export const TRAINING_DEMO_CENTER_ID = '00000000-0000-4000-8000-000000000001';
export const TRAINING_DEMO_ROWKEY = 'DEMO_CENTER_000000';
export const TRAINING_DEMO_LEGACY_EMAIL = 'center000000@skc.com';
export const TRAINING_DEMO_PRES_EMAIL = 'demo-president@umd.ksr.local';
export const TRAINING_DEMO_MEM_EMAIL = 'demo-member@umd.ksr.local';
export const TRAINING_DEMO_CENTER_NAME = 'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนสาธิต';
export const TRAINING_DEMO_COMMITTEE_IDS = [
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000102',
  '00000000-0000-4000-8000-000000000103',
  '00000000-0000-4000-8000-000000000104',
  '00000000-0000-4000-8000-000000000105',
  '00000000-0000-4000-8000-000000000106',
  '00000000-0000-4000-8000-000000000107',
  '00000000-0000-4000-8000-000000000108',
  '00000000-0000-4000-8000-000000000109',
];

export function buildDemoCommittees(
  centerUuid: string | null,
  presUserId: string | null,
  memUserId: string | null
) {
  const base = {
    legacy_center_key: TRAINING_DEMO_ROWKEY,
    center_id: centerUuid,
    province: 'กรุงเทพมหานคร',
    district: 'จตุจักร',
    subdistrict: 'ลาดยาว',
    postcode: '10900',
    term_status: 'active',
    is_trained_center_committee: true,
  };

  return [
    { ...base, id: '00000000-0000-4000-8000-000000000101', legacy_committee_key: 'DEMO_CMT_01', title: 'นาย', first_name: 'สมชาย', last_name: 'ใจดี', committee_role: 'ประธานคณะทำงาน', phone: '0800000001', citizen_id: '1000000000009', auth_user_id: presUserId, address_no: '99/1' },
    { ...base, id: '00000000-0000-4000-8000-000000000102', legacy_committee_key: 'DEMO_CMT_02', title: 'นาย', first_name: 'สมปอง', last_name: 'รักสงบ', committee_role: 'รองประธานคณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/2' },
    { ...base, id: '00000000-0000-4000-8000-000000000103', legacy_committee_key: 'DEMO_CMT_03', title: 'นางสาว', first_name: 'สมหญิง', last_name: 'รักยุติธรรม', committee_role: 'คณะทำงานและเลขานุการ', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/3' },
    { ...base, id: '00000000-0000-4000-8000-000000000104', legacy_committee_key: 'DEMO_CMT_04', title: 'นาย', first_name: 'สมศักดิ์', last_name: 'มั่นคง', committee_role: 'คณะทำงานและเหรัญญิก', phone: '0800000000', citizen_id: '1000000000017', auth_user_id: memUserId, address_no: '99/4' },
    { ...base, id: '00000000-0000-4000-8000-000000000105', legacy_committee_key: 'DEMO_CMT_05', title: 'นาง', first_name: 'สมศรี', last_name: 'มีเมตตา', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/5' },
    { ...base, id: '00000000-0000-4000-8000-000000000106', legacy_committee_key: 'DEMO_CMT_06', title: 'นาย', first_name: 'สมบูรณ์', last_name: 'ร่วมใจ', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/6' },
    { ...base, id: '00000000-0000-4000-8000-000000000107', legacy_committee_key: 'DEMO_CMT_07', title: 'นางสาว', first_name: 'สมฤทัย', last_name: 'ใฝ่ธรรม', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/7' },
    { ...base, id: '00000000-0000-4000-8000-000000000108', legacy_committee_key: 'DEMO_CMT_08', title: 'นาย', first_name: 'สมหมาย', last_name: 'เที่ยงธรรม', committee_role: 'ที่ปรึกษา', phone: '0800000008', citizen_id: null, auth_user_id: null, address_no: '99/8' },
    { ...base, id: '00000000-0000-4000-8000-000000000109', legacy_committee_key: 'DEMO_CMT_09', title: 'นาง', first_name: 'สมพร', last_name: 'เปี่ยมสุข', committee_role: 'ที่ปรึกษา', phone: '0800000009', citizen_id: null, auth_user_id: null, address_no: '99/9' },
  ];
}

async function ensureDemoAccount(
  admin: SupabaseClient,
  email: string,
  displayName: string,
  phone: string
): Promise<UserProfile | null> {
  const { data: existing } = await admin
    .from('app_user_profiles')
    .select('id')
    .ilike('email', email)
    .maybeSingle();

  let uid = existing?.id || '';
  if (!uid) {
    const { data: created } = await admin.auth.admin.createUser({
      email,
      password: '123456',
      email_confirm: true,
      user_metadata: { full_name: displayName, unit_code: TRAINING_DEMO_UNIT_CODE, role: 'user' },
    });
    if (created?.user?.id) {
      uid = created.user.id;
    } else {
      const { data: listRes } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      uid = listRes?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id || '';
    }
  }
  if (!uid) return null;

  const row: UserProfile = {
    id: uid,
    unit_code: TRAINING_DEMO_UNIT_CODE,
    email,
    role: 'user',
    status: 'เปิด',
    name: displayName,
    province: 'กรุงเทพมหานคร',
    district: 'จตุจักร',
    subdistrict: 'ลาดยาว',
    phone,
  };

  const { error: upErr } = await admin.from('app_user_profiles').upsert(
    { ...row, center_code: TRAINING_DEMO_UNIT_CODE, legacy_center_key: TRAINING_DEMO_ROWKEY },
    { onConflict: 'id' }
  );
  if (upErr) {
    await admin.from('app_user_profiles').upsert(row, { onConflict: 'id' });
  }
  return row;
}

export async function ensureTrainingDemoCenter(
  admin: SupabaseClient,
  opts: { resetVerifyState?: boolean } = {}
): Promise<{
  centerProfile: UserProfile | null;
  presidentProfile: UserProfile | null;
  memberProfile: UserProfile | null;
} | null> {
  if (!isTrainingEnv() && !opts.resetVerifyState) return null;

  const [centerProfile, presidentProfile, memberProfile, { data: sampleCenter }] = await Promise.all([
    ensureDemoAccount(admin, TRAINING_DEMO_LEGACY_EMAIL, TRAINING_DEMO_CENTER_NAME, '0800000000'),
    ensureDemoAccount(admin, TRAINING_DEMO_PRES_EMAIL, 'นายสมชาย ใจดี', '0800000001'),
    ensureDemoAccount(admin, TRAINING_DEMO_MEM_EMAIL, 'นายสมศักดิ์ มั่นคง', '0800000000'),
    admin.from('mediation_centers').select('fiscal_year, type, region, status').limit(1).maybeSingle(),
  ]);

  let resolvedCenterId: string | null = null;
  const { data: exCenter } = await admin
    .from('mediation_centers')
    .select('id')
    .eq('center_code', TRAINING_DEMO_UNIT_CODE)
    .limit(1)
    .maybeSingle();

  if (exCenter?.id) {
    resolvedCenterId = exCenter.id;
  } else {
    const { data: insCenter } = await admin
      .from('mediation_centers')
      .upsert(
        {
          id: TRAINING_DEMO_CENTER_ID,
          legacy_rowkey: TRAINING_DEMO_ROWKEY,
          center_code: TRAINING_DEMO_UNIT_CODE,
          name: TRAINING_DEMO_CENTER_NAME,
          fiscal_year: sampleCenter?.fiscal_year || '2568',
          type: sampleCenter?.type || 'community',
          region: sampleCenter?.region || 'กรุงเทพมหานคร',
          status: sampleCenter?.status || 'ขึ้นทะเบียนแล้ว',
          province: 'กรุงเทพมหานคร',
          district: 'จตุจักร',
          subdistrict: 'ลาดยาว',
          postcode: '10900',
          phone: '0800000000',
        },
        { onConflict: 'id' }
      )
      .select('id')
      .maybeSingle();
    resolvedCenterId = insCenter?.id || null;
  }

  const { count } = await admin
    .from('mediation_center_committees')
    .select('id', { count: 'exact', head: true })
    .eq('legacy_center_key', TRAINING_DEMO_ROWKEY);

  if (opts.resetVerifyState || (count || 0) < 9) {
    const trySeed = async (cid: string | null) => {
      const raw = buildDemoCommittees(cid, presidentProfile?.id || null, memberProfile?.id || null);
      const withTokens = raw.map((m) => ({ ...m, verify_token: null, verify_token_used_at: null }));
      const r1 = await admin.from('mediation_center_committees').upsert(withTokens, { onConflict: 'id' });
      if (!r1.error) return true;
      const r2 = await admin.from('mediation_center_committees').upsert(raw, { onConflict: 'id' });
      if (!r2.error) return true;
      const basic = raw.map(({ auth_user_id: _a, ...rest }) => rest);
      const r3 = await admin.from('mediation_center_committees').upsert(basic, { onConflict: 'id' });
      return !r3.error;
    };

    const ok = await trySeed(resolvedCenterId);
    if (!ok && resolvedCenterId !== null) {
      await trySeed(null);
    }
  }

  const gradeUid = presidentProfile?.id || centerProfile?.id || null;
  if (gradeUid) {
    await admin.from('mediation_center_grades').upsert(
      [
        { user_id: gradeUid, unit_code: TRAINING_DEMO_UNIT_CODE, year: '2568', grade: 'A', score: 88 },
        { user_id: gradeUid, unit_code: TRAINING_DEMO_UNIT_CODE, year: '2569', grade: 'A', score: 88 },
      ],
      { onConflict: 'unit_code,year' }
    );
  }

  return { centerProfile, presidentProfile, memberProfile };
}
