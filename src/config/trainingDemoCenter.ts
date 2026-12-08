import type { SupabaseClient } from '@supabase/supabase-js';
import { isTrainingEnv } from '@/utils/env';

export const TRAINING_DEMO_UNIT_CODE = 'ศกช.กท 000000';
export const TRAINING_DEMO_CENTER_ID = '00000000-0000-4000-8000-000000000001';
export const TRAINING_DEMO_ROWKEY = 'DEMO_CENTER_000000';
export const TRAINING_DEMO_EMAIL = 'demo-center000000@umd.ksr.local';
export const TRAINING_DEMO_CENTER_NAME = 'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนสาธิต (ชุดข้อมูลฝึกอบรม)';

export function buildDemoCommittees(demoAuthUserId: string) {
  const base = {
    legacy_center_key: TRAINING_DEMO_ROWKEY,
    center_id: TRAINING_DEMO_CENTER_ID,
    province: 'กรุงเทพมหานคร',
    district: 'จตุจักร',
    subdistrict: 'ลาดยาว',
    postcode: '10900',
    term_status: 'active',
    is_trained_center_committee: true,
  };

  return [
    { ...base, legacy_committee_key: 'DEMO_CMT_01', title: 'นาย', first_name: 'สมชาย', last_name: 'ใจดี', committee_role: 'ประธานคณะทำงาน', phone: '0800000001', citizen_id: '1000000000009', auth_user_id: demoAuthUserId, address_no: '99/1' },
    { ...base, legacy_committee_key: 'DEMO_CMT_02', title: 'นาย', first_name: 'สมปอง', last_name: 'รักสงบ', committee_role: 'รองประธานคณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/2' },
    { ...base, legacy_committee_key: 'DEMO_CMT_03', title: 'นางสาว', first_name: 'สมหญิง', last_name: 'รักยุติธรรม', committee_role: 'คณะทำงานและเลขานุการ', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/3' },
    { ...base, legacy_committee_key: 'DEMO_CMT_04', title: 'นาย', first_name: 'สมศักดิ์', last_name: 'มั่นคง', committee_role: 'คณะทำงานและเหรัญญิก', phone: '0800000000', citizen_id: '1000000000017', auth_user_id: demoAuthUserId, address_no: '99/4' },
    { ...base, legacy_committee_key: 'DEMO_CMT_05', title: 'นาง', first_name: 'สมศรี', last_name: 'มีเมตตา', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/5' },
    { ...base, legacy_committee_key: 'DEMO_CMT_06', title: 'นาย', first_name: 'สมบูรณ์', last_name: 'ร่วมใจ', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/6' },
    { ...base, legacy_committee_key: 'DEMO_CMT_07', title: 'นางสาว', first_name: 'สมฤทัย', last_name: 'ใฝ่ธรรม', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/7' },
    { ...base, legacy_committee_key: 'DEMO_CMT_08', title: 'นาย', first_name: 'สมหมาย', last_name: 'เที่ยงธรรม', committee_role: 'ที่ปรึกษา', phone: '0800000008', citizen_id: null, auth_user_id: null, address_no: '99/8' },
    { ...base, legacy_committee_key: 'DEMO_CMT_09', title: 'นาง', first_name: 'สมพร', last_name: 'เปี่ยมสุข', committee_role: 'ที่ปรึกษา', phone: '0800000009', citizen_id: null, auth_user_id: null, address_no: '99/9' },
  ];
}

export async function ensureTrainingDemoCenter(
  admin: SupabaseClient,
  opts: { resetVerifyState?: boolean } = {}
) {
  if (!isTrainingEnv() && !opts.resetVerifyState) return null;

  const { data: existingProf } = await admin
    .from('app_user_profiles')
    .select('id, unit_code, email, role, status, name, province, district, subdistrict, phone')
    .eq('unit_code', TRAINING_DEMO_UNIT_CODE)
    .maybeSingle();

  let demoUserId = existingProf?.id || '';
  if (!demoUserId) {
    const { data: created } = await admin.auth.admin.createUser({
      email: TRAINING_DEMO_EMAIL,
      password: 'ksr-demo-center-000000',
      email_confirm: true,
      user_metadata: { full_name: TRAINING_DEMO_CENTER_NAME, unit_code: TRAINING_DEMO_UNIT_CODE, role: 'user' },
    });
    if (created?.user?.id) {
      demoUserId = created.user.id;
    } else {
      const { data: listRes } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      demoUserId = listRes?.users?.find((u) => u.email?.toLowerCase() === TRAINING_DEMO_EMAIL)?.id || '';
    }
  }
  if (!demoUserId) return null;

  const profileRow = {
    id: demoUserId,
    unit_code: TRAINING_DEMO_UNIT_CODE,
    center_code: TRAINING_DEMO_UNIT_CODE,
    legacy_center_key: TRAINING_DEMO_ROWKEY,
    email: TRAINING_DEMO_EMAIL,
    role: 'user' as const,
    status: 'เปิด' as const,
    name: TRAINING_DEMO_CENTER_NAME,
    province: 'กรุงเทพมหานคร',
    district: 'จตุจักร',
    subdistrict: 'ลาดยาว',
    phone: '0800000000',
  };

  await admin.from('app_user_profiles').upsert(profileRow, { onConflict: 'id' });
  await admin.from('mediation_centers').upsert(
    {
      id: TRAINING_DEMO_CENTER_ID,
      legacy_rowkey: TRAINING_DEMO_ROWKEY,
      center_code: TRAINING_DEMO_UNIT_CODE,
      name: TRAINING_DEMO_CENTER_NAME,
      province: 'กรุงเทพมหานคร',
      district: 'จตุจักร',
      subdistrict: 'ลาดยาว',
      zip_code: '10900',
      phone: '0800000000',
      status: 'ดำเนินการอยู่',
    },
    { onConflict: 'id' }
  );

  const demoMembers = buildDemoCommittees(demoUserId).map((m) => ({
    ...m,
    verify_token: null,
    verify_token_used_at: null,
  }));
  await admin.from('mediation_center_committees').upsert(demoMembers, {
    onConflict: 'legacy_committee_key',
    ignoreDuplicates: !opts.resetVerifyState,
  });

  await admin.from('mediation_center_grades').upsert(
    [
      { user_id: demoUserId, unit_code: TRAINING_DEMO_UNIT_CODE, year: '2568', grade: 'A', score: 88 },
      { user_id: demoUserId, unit_code: TRAINING_DEMO_UNIT_CODE, year: '2569', grade: 'A', score: 88 },
    ],
    { onConflict: 'unit_code,year' }
  );

  return profileRow;
}
