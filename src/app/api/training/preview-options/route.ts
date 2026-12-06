import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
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
    .select('id, role')
    .eq('id', userRes.user.id)
    .maybeSingle();

  if (!caller || caller.role !== 'admin') return null;
  return admin;
}

export async function GET(req: Request) {
  const admin = await verifyTrainingAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'อนุญาตเฉพาะผู้ดูแลระบบในโหมดฝึกอบรมเท่านั้น' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action') || 'options';

  if (action === 'options') {
    const [{ data: profiles }, { data: commCenters }, { data: masterCenters }] = await Promise.all([
      admin
        .from('app_user_profiles')
        .select('id, unit_code, email, role, status, name, province, district, subdistrict, phone')
        .eq('role', 'user')
        .eq('status', 'เปิด')
        .order('province', { ascending: true })
        .limit(300),
      admin.from('mediation_center_committees').select('center_id').limit(1500),
      admin.from('mediation_centers').select('id, center_code, province').limit(1500),
    ]);

    const centerIdsWithMembers = new Set((commCenters || []).map((c: any) => c.center_id).filter(Boolean));
    const codesWithMembers = new Set<string>();
    const provinceSet = new Set<string>();

    for (const mc of masterCenters || []) {
      if (mc.province) provinceSet.add(mc.province);
      if (mc.center_code && centerIdsWithMembers.has(mc.id)) {
        codesWithMembers.add(mc.center_code);
      }
    }

    const list = (profiles || []).map((p: any) => {
      if (p.province) provinceSet.add(p.province);
      return {
        ...p,
        hasCommittees: Boolean(p.unit_code && codesWithMembers.has(p.unit_code)),
      };
    });

    list.sort((a: any, b: any) => {
      if (a.hasCommittees !== b.hasCommittees) return a.hasCommittees ? -1 : 1;
      return String(a.name || a.unit_code).localeCompare(String(b.name || b.unit_code), 'th');
    });

    const provinces = [...provinceSet].filter((p) => p && p !== '-').sort((a, b) => a.localeCompare(b, 'th'));
    return NextResponse.json({ centers: list.slice(0, 120), provinces });
  }

  if (action === 'committees') {
    const unitCode = (searchParams.get('unitCode') || '').trim();
    if (!unitCode) return NextResponse.json({ members: [] });

    const { data: mc } = await admin
      .from('mediation_centers')
      .select('id, legacy_rowkey')
      .eq('center_code', unitCode)
      .maybeSingle();

    if (!mc) return NextResponse.json({ members: [] });

    const { data: members } = await admin
      .from('mediation_center_committees')
      .select('id, title, first_name, last_name, committee_role, phone, citizen_id, auth_user_id, term_status')
      .eq('center_id', mc.id);

    // ปกป้อง PDPA: ไม่ส่งเลขบัตรจริงออกทาง API ส่งเฉพาะตัวบ่งชี้ความครบ 13 หลัก
    const sanitized = (members || []).map((m: any) => ({
      ...m,
      citizen_id:
        m.citizen_id && String(m.citizen_id).replace(/\D/g, '').length === 13 ? '1000000000000' : null,
    }));

    return NextResponse.json({ members: sanitized });
  }

  if (action === 'summary') {
    const userId = searchParams.get('userId') || '';
    const province = searchParams.get('province') || '';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const yearBE = searchParams.get('yearBE') || '';

    let targetUserIds: string[] | null = null;
    if (userId) {
      targetUserIds = [userId];
    } else if (province) {
      const { data: provUsers } = await admin
        .from('app_user_profiles')
        .select('id')
        .eq('role', 'user')
        .eq('province', province);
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
      if (targetUserIds) q = q.in('user_id', targetUserIds);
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
      countTable('pmo_project_budgets', 'id, budget_amount', 'approval_date'),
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
