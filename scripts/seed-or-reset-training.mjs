import { createClient } from '@supabase/supabase-js';

const PROD_URL = process.env.PROD_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const PROD_KEY = process.env.PROD_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const TRAIN_URL = process.env.TRAINING_SUPABASE_URL || '';
const TRAIN_KEY = process.env.TRAINING_SUPABASE_SERVICE_ROLE_KEY || '';

if (!TRAIN_URL || !TRAIN_KEY) {
  console.error('กรุณากำหนด TRAINING_SUPABASE_URL และ TRAINING_SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

if (
  TRAIN_URL.includes('uvogfersksxhqznqsqhu') ||
  TRAIN_URL.includes('kqwrszghsuqgoqxjieqf')
) {
  console.error('ABORTED: ห้ามรันสคริปต์นี้กับฐานข้อมูลใช้งานจริงเด็ดขาด!');
  process.exit(1);
}

const isReset = process.argv.includes('--reset');
const prodDb = createClient(PROD_URL, PROD_KEY, { auth: { persistSession: false } });
const trainDb = createClient(TRAIN_URL, TRAIN_KEY, { auth: { persistSession: false } });

const UMD_REPORT_TABLES = [
  'mediation_award_reviews',
  'mediation_award_assignments',
  'mediation_award_assessors',
  'mediation_meeting_attendees',
  'mediation_meetings',
  'mediation_activities',
  'mediation_trainings',
  'mediation_zero_reports',
  'mediation_self_assessments',
  'mediation_fund_requests',
  'dispute_ems_reports',
  'dispute_other_laws',
  'pmo_center_budget_items',
  'pmo_center_budgets',
  'pmo_center_plans',
];

async function emptyTrainingStorageBucket(bucketName) {
  let deleted = 0;
  async function listRecursive(prefix) {
    const { data, error } = await trainDb.storage.from(bucketName).list(prefix, { limit: 1000 });
    if (error || !data?.length) return [];
    const files = [];
    for (const item of data) {
      const fullPath = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) {
        const nested = await listRecursive(fullPath);
        files.push(...nested);
      } else {
        files.push(fullPath);
      }
    }
    return files;
  }
  const allPaths = await listRecursive('');
  for (let i = 0; i < allPaths.length; i += 100) {
    const batch = allPaths.slice(i, i + 100);
    const { error } = await trainDb.storage.from(bucketName).remove(batch);
    if (!error) deleted += batch.length;
  }
  console.log(`  - ล้างไฟล์ซ้อมมือใน Storage (${bucketName}): ${deleted} ไฟล์`);
}

async function upsertChunks(table, rows, conflict, size = 200) {
  for (let i = 0; i < rows.length; i += size) {
    const { error } = await trainDb.from(table).upsert(rows.slice(i, i + size), conflict ? { onConflict: conflict } : undefined);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  console.log(`  ✓ ${table}: ${rows.length} รายการ`);
}

async function main() {
  console.log(`เตรียมฐานข้อมูลห้องฝึกอบรม UMD -> ${TRAIN_URL} (reset=${isReset})`);

  if (isReset) {
    for (const tbl of UMD_REPORT_TABLES) {
      await trainDb.from(tbl).delete().not('id', 'is', null);
      console.log(`  - ล้างข้อมูลซ้อมมือใน ${tbl} แล้ว`);
    }
    await emptyTrainingStorageBucket('documents');
  }

  const [{ data: statuses }, { data: laws }, { data: award }, { data: awardRounds }, { data: regSettings }] = await Promise.all([
    prodDb.from('dispute_case_statuses').select('case_type, status_name'),
    prodDb.from('dispute_other_law_options').select('law_name, category_name, display_label'),
    prodDb.from('mediation_award_settings').select('*').eq('id', 1),
    prodDb.from('mediation_award_rounds').select('*'),
    prodDb.from('mediation_registry_settings').select('*'),
  ]);

  if (statuses?.length) await upsertChunks('dispute_case_statuses', statuses, 'case_type,status_name');
  if (laws?.length) await upsertChunks('dispute_other_law_options', laws, 'display_label');
  if (award?.length) await upsertChunks('mediation_award_settings', award, 'id');
  if (awardRounds?.length) await upsertChunks('mediation_award_rounds', awardRounds, 'year');
  if (regSettings?.length) {
    const safeSettings = regSettings.map((s) => ({ ...s, updated_by: null }));
    await upsertChunks('mediation_registry_settings', safeSettings, 'id');
  }

  // 1. คัดลอก mediation_centers ทั้งหมดก่อน (รวม order_pdf_url และล้าง draft_*_batch_id เพื่อไม่ติด FK)
  for (let from = 0; ; from += 1000) {
    const { data: centers, error } = await prodDb
      .from('mediation_centers')
      .select('*')
      .order('id', { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`fetch mediation_centers: ${error.message}`);
    if (!centers?.length) break;
    const safeCenters = centers.map((c) => ({
      ...c,
      draft_registration_batch_id: null,
      draft_amendment_batch_id: null,
      draft_extension_batch_id: null,
      draft_termination_batch_id: null,
      ...(c.zip_code ? { zip_code: String(c.zip_code).slice(0, 10) } : {}),
    }));
    await upsertChunks('mediation_centers', safeCenters, 'id');
    if (centers.length < 1000) break;
  }

  // 2. นำเข้าคณะทำงานทั้งหมด (รวม order_history) โดยตัดเลขบัตรประชาชนและเบอร์โทรส่วนตัวออก (PDPA Safe)
  for (let from = 0; ; from += 1000) {
    const { data: comms, error } = await prodDb
      .from('mediation_center_committees')
      .select('*')
      .order('id', { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`fetch mediation_center_committees: ${error.message}`);
    if (!comms?.length) break;
    const scrubbed = comms.map((c) => ({
      ...c,
      citizen_id: null,
      phone: '080-000-0000',
      email: null,
      auth_user_id: null,
    }));
    await upsertChunks('mediation_center_committees', scrubbed, 'legacy_committee_key');
    if (comms.length < 1000) break;
  }

  // 3. คัดลอกทะเบียนประวัติประกาศและคำสั่งนายทะเบียน (mediation_center_orders พร้อม pdf_url และ member_snapshot)
  for (let from = 0; ; from += 1000) {
    const { data: orders, error } = await prodDb
      .from('mediation_center_orders')
      .select('*')
      .order('id', { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`fetch mediation_center_orders: ${error.message}`);
    if (!orders?.length) break;
    const safeOrders = orders.map(({ id: _ignoreId, ...o }) => ({
      ...o,
      created_by: null,
    }));
    await upsertChunks('mediation_center_orders', safeOrders, 'center_id,order_type,order_no,order_year');
    if (orders.length < 1000) break;
  }

  // 4. คัดลอกผลประเมินศูนย์ (mediation_center_assessments) ทั้งหมด
  for (let from = 0; ; from += 1000) {
    const { data: assess, error } = await prodDb
      .from('mediation_center_assessments')
      .select('*')
      .order('id', { ascending: true })
      .range(from, from + 999);
    if (error) throw new Error(`fetch mediation_center_assessments: ${error.message}`);
    if (!assess?.length) break;
    await upsertChunks('mediation_center_assessments', assess, 'id');
    if (assess.length < 1000) break;
  }

  // 4. สร้าง/รีเซ็ตชุดข้อมูลศูนย์สาธิตถาวรสำหรับวิทยากร (ศกช.กท 000000) โดยไม่กระทบศูนย์จริง
  const DEMO_CODE = 'ศกช.กท 000000';
  const DEMO_CENTER_ID = '00000000-0000-4000-8000-000000000001';
  const DEMO_ROWKEY = 'DEMO_CENTER_000000';
  const DEMO_NAME = 'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนสาธิต';

  const ensureDemoUser = async (email, displayName, phone) => {
    const { data: ex } = await trainDb.from('app_user_profiles').select('id').ilike('email', email).maybeSingle();
    let uid = ex?.id || '';
    if (!uid) {
      const { data: created } = await trainDb.auth.admin.createUser({
        email, password: '123456', email_confirm: true,
        user_metadata: { full_name: displayName, unit_code: DEMO_CODE, role: 'user' },
      });
      uid = created?.user?.id || '';
      if (!uid) {
        const { data: listRes } = await trainDb.auth.admin.listUsers({ page: 1, perPage: 1000 });
        uid = listRes?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id || '';
      }
    }
    if (uid) {
      await trainDb.from('app_user_profiles').upsert({
        id: uid, unit_code: DEMO_CODE, center_code: DEMO_CODE, legacy_center_key: DEMO_ROWKEY,
        email, role: 'user', status: 'เปิด', name: displayName,
        province: 'กรุงเทพมหานคร', district: 'จตุจักร', subdistrict: 'ลาดยาว', phone,
      }, { onConflict: 'id' });
    }
    return uid;
  };

  const [centerUid, presUid, memUid] = await Promise.all([
    ensureDemoUser('center000000@skc.com', DEMO_NAME, '0800000000'),
    ensureDemoUser('demo-president@umd.ksr.local', 'นายสมชาย ใจดี', '0800000001'),
    ensureDemoUser('demo-member@umd.ksr.local', 'นายสมศักดิ์ มั่นคง', '0800000000'),
  ]);

  if (presUid || centerUid) {
    const { data: sampleCenter } = await trainDb.from('mediation_centers').select('fiscal_year, type, region, status').limit(1).maybeSingle();
    const { data: insC } = await trainDb.from('mediation_centers').upsert({
      id: DEMO_CENTER_ID, legacy_rowkey: DEMO_ROWKEY, center_code: DEMO_CODE, name: DEMO_NAME,
      fiscal_year: sampleCenter?.fiscal_year || '2568',
      type: sampleCenter?.type || 'community',
      region: sampleCenter?.region || 'กรุงเทพมหานคร',
      status: sampleCenter?.status || 'ขึ้นทะเบียนแล้ว',
      province: 'กรุงเทพมหานคร', district: 'จตุจักร', subdistrict: 'ลาดยาว',
      postcode: '10900', phone: '0800000000',
    }, { onConflict: 'id' }).select('id').maybeSingle();

    const base = {
      legacy_center_key: DEMO_ROWKEY, center_id: insC?.id || null,
      province: 'กรุงเทพมหานคร', district: 'จตุจักร', subdistrict: 'ลาดยาว', postcode: '10900',
      term_status: 'active', is_trained_center_committee: true, verify_token: null, verify_token_used_at: null,
    };
    const demoMembers = [
      { ...base, id: '00000000-0000-4000-8000-000000000101', legacy_committee_key: 'DEMO_CMT_01', title: 'นาย', first_name: 'สมชาย', last_name: 'ใจดี', committee_role: 'ประธานคณะทำงาน', phone: '0800000001', citizen_id: '1000000000009', auth_user_id: presUid || null, address_no: '99/1' },
      { ...base, id: '00000000-0000-4000-8000-000000000102', legacy_committee_key: 'DEMO_CMT_02', title: 'นาย', first_name: 'สมปอง', last_name: 'รักสงบ', committee_role: 'รองประธานคณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/2' },
      { ...base, id: '00000000-0000-4000-8000-000000000103', legacy_committee_key: 'DEMO_CMT_03', title: 'นางสาว', first_name: 'สมหญิง', last_name: 'รักยุติธรรม', committee_role: 'คณะทำงานและเลขานุการ', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/3' },
      { ...base, id: '00000000-0000-4000-8000-000000000104', legacy_committee_key: 'DEMO_CMT_04', title: 'นาย', first_name: 'สมศักดิ์', last_name: 'มั่นคง', committee_role: 'คณะทำงานและเหรัญญิก', phone: '0800000000', citizen_id: '1000000000017', auth_user_id: memUid || null, address_no: '99/4' },
      { ...base, id: '00000000-0000-4000-8000-000000000105', legacy_committee_key: 'DEMO_CMT_05', title: 'นาง', first_name: 'สมศรี', last_name: 'มีเมตตา', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/5' },
      { ...base, id: '00000000-0000-4000-8000-000000000106', legacy_committee_key: 'DEMO_CMT_06', title: 'นาย', first_name: 'สมบูรณ์', last_name: 'ร่วมใจ', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/6' },
      { ...base, id: '00000000-0000-4000-8000-000000000107', legacy_committee_key: 'DEMO_CMT_07', title: 'นางสาว', first_name: 'สมฤทัย', last_name: 'ใฝ่ธรรม', committee_role: 'คณะทำงาน', phone: null, citizen_id: null, auth_user_id: null, address_no: '99/7' },
      { ...base, id: '00000000-0000-4000-8000-000000000108', legacy_committee_key: 'DEMO_CMT_08', title: 'นาย', first_name: 'สมหมาย', last_name: 'เที่ยงธรรม', committee_role: 'ที่ปรึกษา', phone: '0800000008', citizen_id: null, auth_user_id: null, address_no: '99/8' },
      { ...base, id: '00000000-0000-4000-8000-000000000109', legacy_committee_key: 'DEMO_CMT_09', title: 'นาง', first_name: 'สมพร', last_name: 'เปี่ยมสุข', committee_role: 'ที่ปรึกษา', phone: '0800000009', citizen_id: null, auth_user_id: null, address_no: '99/9' },
    ];
    await upsertChunks('mediation_center_committees', demoMembers, 'id');

    await trainDb.from('mediation_center_grades').upsert([
      { user_id: presUid || centerUid, unit_code: DEMO_CODE, year: '2568', grade: 'A', score: 88 },
      { user_id: presUid || centerUid, unit_code: DEMO_CODE, year: '2569', grade: 'A', score: 88 },
    ], { onConflict: 'unit_code,year' });
    console.log(`  ✓ เตรียมศูนย์สาธิตถาวร (${DEMO_CODE}) และคณะทำงานสมมติ 9 ท่านเรียบร้อยแล้ว`);
  }

  console.log('เตรียมข้อมูลตั้งต้นห้องฝึกอบรมเสร็จสมบูรณ์!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
