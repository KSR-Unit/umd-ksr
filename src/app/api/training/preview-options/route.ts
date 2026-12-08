import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  TRAINING_DEMO_CENTER_ID,
  TRAINING_DEMO_UNIT_CODE,
  ensureTrainingDemoCenter,
} from '@/config/trainingDemoCenter';
import { isTrainingEnv } from '@/utils/env';

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function verifyTrainingAdmin(req: Request) {
  if (!isTrainingEnv()) return null;
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  const admin = getAdminClient();
  if (!admin) return null;

  const { data: userRes, error: authErr } = await admin.auth.getUser(token);
  if (authErr || !userRes?.user) return null;

  const { data: caller } = await admin
    .from('app_user_profiles')
    .select('id, role, province')
    .eq('id', userRes.user.id)
    .maybeSingle();

  if (!caller || (caller.role !== 'admin' && caller.role !== 'subadmin')) return null;
  return { admin, caller };
}

export async function GET(req: Request) {
  const verified = await verifyTrainingAdmin(req);
  if (!verified) {
    return NextResponse.json({ error: 'อนุญาตเฉพาะเจ้าหน้าที่ในโหมดฝึกอบรมเท่านั้น' }, { status: 403 });
  }
  const { admin, caller } = verified;

  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action') || 'options';

  if (action !== 'summary' && caller.role !== 'admin') {
    return NextResponse.json({ error: 'อนุญาตเฉพาะผู้ดูแลระบบเท่านั้น' }, { status: 403 });
  }

  if (action === 'options') {
    const [demoSet, { data: masterCenters }] = await Promise.all([
      ensureTrainingDemoCenter(admin),
      admin
        .from('mediation_centers')
        .select('province')
        .neq('center_code', TRAINING_DEMO_UNIT_CODE)
        .limit(1500),
    ]);

    const provinceSet = new Set<string>();
    for (const mc of masterCenters || []) {
      if (mc.province && mc.province !== '-') provinceSet.add(mc.province);
    }
    const provinces = [...provinceSet].sort((a, b) => a.localeCompare(b, 'th'));

    return NextResponse.json({
      presidentProfile: demoSet?.presidentProfile || demoSet?.centerProfile || null,
      memberProfile: demoSet?.memberProfile || demoSet?.centerProfile || null,
      provinces,
    });
  }

  if (action === 'committees') {
    const unitCode = (searchParams.get('unitCode') || '').trim();
    if (!unitCode) return NextResponse.json({ members: [] });

    const isDemo = unitCode === TRAINING_DEMO_UNIT_CODE;
    if (isDemo) {
      await ensureTrainingDemoCenter(admin);
    }

    let list: any[] = [];
    if (isDemo) {
      const { data: members, error: mErr } = await admin
        .from('mediation_center_committees')
        .select('id, title, first_name, last_name, committee_role, phone, citizen_id, auth_user_id, term_status')
        .or(`legacy_center_key.eq.DEMO_CENTER_000000,center_id.eq.${TRAINING_DEMO_CENTER_ID}`);

      if (!mErr && members) {
        list = members;
      } else {
        const { data: basic } = await admin
          .from('mediation_center_committees')
          .select('id, title, first_name, last_name, committee_role, phone, citizen_id, term_status')
          .or(`legacy_center_key.eq.DEMO_CENTER_000000,center_id.eq.${TRAINING_DEMO_CENTER_ID}`);
        list = (basic || []).map((b: any) => ({
          ...b,
          auth_user_id: b.citizen_id ? '00000000-0000-4000-8000-000000000099' : null,
        }));
      }
    } else {
      const { data: mc } = await admin
        .from('mediation_centers')
        .select('id')
        .eq('center_code', unitCode)
        .maybeSingle();
      if (mc?.id) {
        const { data: members } = await admin
          .from('mediation_center_committees')
          .select('id, title, first_name, last_name, committee_role, phone, citizen_id, auth_user_id, term_status')
          .eq('center_id', mc.id);
        list = members || [];
      }
    }

    const sanitized = list.map((m: any) => ({
      ...m,
      citizen_id:
        m.citizen_id && String(m.citizen_id).replace(/\D/g, '').length === 13 ? '1000000000009' : null,
    }));

    return NextResponse.json({ members: sanitized });
  }

  if (action === 'summary') {
    const userId = searchParams.get('userId') || '';
    const province = searchParams.get('province') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const yearBE = searchParams.get('yearBE') || '';

    const isDemoUser = searchParams.get('unitCode') === TRAINING_DEMO_UNIT_CODE;
    let targetUserIds: string[] | null = null;
    if (userId && !isDemoUser) {
      targetUserIds = [userId];
    } else if (!isDemoUser && province) {
      const { data: provUsers } = await admin
        .from('app_user_profiles')
        .select('id')
        .eq('role', 'user')
        .eq('province', province)
        .neq('unit_code', TRAINING_DEMO_UNIT_CODE);
      targetUserIds = (provUsers || []).map((u: any) => u.id);
      if (targetUserIds.length === 0) {
        return NextResponse.json({
          meetings: 0, plans: 0, activities: 0, trainings: 0, budgets: 0,
          emsReports: 0, otherLaws: 0, totalBudget: 0, totalDisputeValue: 0,
          successCount: 0, failCount: 0,
        });
      }
    }

    const countTable = async (table: string, selectCols: string, dateCol?: string, yearCol?: string) => {
      let q = admin.from(table).select(selectCols).eq('status', 'Active');
      if (isDemoUser) {
        q = q.eq('unit_code', TRAINING_DEMO_UNIT_CODE);
      } else if (targetUserIds) {
        q = q.in('user_id', targetUserIds);
      } else {
        // มุมมองแอดมินส่วนกลาง: ไม่นับข้อมูลที่กรอกซ้อมในศูนย์สาธิต
        q = q.neq('unit_code', TRAINING_DEMO_UNIT_CODE);
      }
      if (yearCol && yearBE) q = q.eq(yearCol, yearBE);
      if (dateCol && startDate && endDate) q = q.gte(dateCol, startDate).lte(dateCol, endDate);
      const { data } = await q;
      return (data as any[]) || [];
    };

    const [meetings, plans, activities, trainings, budgets, ems, otherLaws] = await Promise.all([
      countTable('mediation_meetings', 'id', 'meeting_date'),
      countTable('pmo_center_plans', 'id', undefined, 'year'),
      countTable('mediation_activities', 'id', 'activity_date'),
      countTable('mediation_trainings', 'id', 'training_date'),
      countTable('pmo_center_budgets', 'id, budget_amount', 'approval_date'),
      countTable('dispute_ems_reports', 'id, value_in_dispute, case_final', 'end_date_mediation'),
      countTable('dispute_other_laws', 'id', 'report_date'),
    ]);

    return NextResponse.json({
      meetings: meetings.length,
      plans: plans.length,
      activities: activities.length,
      trainings: trainings.length,
      budgets: budgets.length,
      emsReports: ems.length,
      otherLaws: otherLaws.length,
      totalBudget: budgets.reduce((s, r) => s + (Number(r.budget_amount) || 0), 0),
      totalDisputeValue: ems.reduce((s, r) => s + (Number(r.value_in_dispute) || 0), 0),
      successCount: ems.filter((r) => r.case_final === 'ตกลงกันได้').length,
      failCount: ems.filter((r) => r.case_final === 'ตกลงกันไม่ได้').length,
    });
  }

  return NextResponse.json({ error: 'ไม่รู้จักคำสั่ง' }, { status: 400 });
}
