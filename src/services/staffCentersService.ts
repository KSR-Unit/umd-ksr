import { supabase } from '@/lib/supabase';
import { TRAINING_DEMO_COMMITTEE_IDS, TRAINING_DEMO_UNIT_CODE } from '@/config/trainingDemoCenter';
import { isTrainingEnv } from '@/utils/env';
import type {
  CenterAssessment,
  CenterCommittee,
  LinkedCenterAccount,
  MasterCenter,
  StaffCentersSummary,
} from '@/types/staffCenters';

export async function fetchStaffCentersSummary(): Promise<StaffCentersSummary> {
  if (isTrainingEnv()) {
    const excludeIds = `(${TRAINING_DEMO_COMMITTEE_IDS.join(',')})`;
    const [totalC, activeC, termC, totalComm, trainedComm, estAss, annAss] = await Promise.all([
      supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
      supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE).or('termination_order_no.is.null,termination_order_no.eq.'),
      supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE).not('termination_order_no', 'is', null).neq('termination_order_no', ''),
      supabase.from('mediation_center_committees').select('id', { count: 'exact', head: true }).not('id', 'in', excludeIds),
      supabase.from('mediation_center_committees').select('id', { count: 'exact', head: true }).not('id', 'in', excludeIds).or('is_trained_mediator.eq.true,is_trained_center_committee.eq.true'),
      supabase.from('mediation_center_assessments').select('id', { count: 'exact', head: true }).eq('assessment_type', 'establishment').neq('center_code', TRAINING_DEMO_UNIT_CODE),
      supabase.from('mediation_center_assessments').select('id', { count: 'exact', head: true }).eq('assessment_type', 'annual').neq('center_code', TRAINING_DEMO_UNIT_CODE),
    ]);
    return {
      totalCenters: totalC.count || 0,
      activeCenters: activeC.count || 0,
      terminatedCenters: termC.count || 0,
      totalCommittees: totalComm.count || 0,
      trainedCommittees: trainedComm.count || 0,
      establishmentAssessments: estAss.count || 0,
      annualAssessments: annAss.count || 0,
    };
  }
  const { data, error } = await supabase.rpc('get_staff_centers_summary_rpc');
  if (error) throw error;
  const d = (data || {}) as Record<string, any>;
  return {
    totalCenters: Number(d.totalCenters) || 0,
    activeCenters: Number(d.activeCenters) || 0,
    terminatedCenters: Number(d.terminatedCenters) || 0,
    totalCommittees: Number(d.totalCommittees) || 0,
    trainedCommittees: Number(d.trainedCommittees) || 0,
    establishmentAssessments: Number(d.establishmentAssessments) || 0,
    annualAssessments: Number(d.annualAssessments) || 0,
  };
}

export async function fetchMasterCentersPage(opts: {
  page: number;
  pageSize: number;
  search?: string;
  province?: string;
  statusFilter?: 'all' | 'active' | 'terminated' | 'pending' | 'ready' | 'registered';
  typeFilter?: string;
}) {
  let q = supabase
    .from('mediation_centers')
    .select('id, center_code, name, province, district, subdistrict, phone, status, termination_order_no', {
      count: 'exact',
    });
  if (isTrainingEnv()) {
    q = q.neq('center_code', TRAINING_DEMO_UNIT_CODE);
  }
  const term = (opts.search || '').trim();
  if (term) {
    q = q.or(`name.ilike.%${term}%,center_code.ilike.%${term}%,subdistrict.ilike.%${term}%,district.ilike.%${term}%,province.ilike.%${term}%,order_no.ilike.%${term}%`);
  }
  if (opts.province) q = q.eq('province', opts.province);
  if (opts.statusFilter === 'active') q = q.or('termination_order_no.is.null,termination_order_no.eq.');
  if (opts.statusFilter === 'pending') q = q.eq('status', 'รอตรวจตั้ง').or('termination_order_no.is.null,termination_order_no.eq.');
  if (opts.statusFilter === 'ready') q = q.eq('status', 'พร้อมจัดตั้ง').or('termination_order_no.is.null,termination_order_no.eq.');
  if (opts.statusFilter === 'registered') q = q.or('termination_order_no.is.null,termination_order_no.eq.').neq('status', 'รอตรวจตั้ง').neq('status', 'พร้อมจัดตั้ง');
  if (opts.statusFilter === 'terminated') q = q.not('termination_order_no', 'is', null).neq('termination_order_no', '');
  if (opts.typeFilter) q = q.ilike('center_type_current', `%${opts.typeFilter}%`);

  const from = (opts.page - 1) * opts.pageSize;
  const { data, count, error } = await q
    .order('province', { ascending: true })
    .order('center_code', { ascending: true })
    .range(from, from + opts.pageSize - 1);

  if (error) throw error;
  return { rows: (data as MasterCenter[]) || [], count: count || 0 };
}

export async function fetchMasterCenterDetail(id: string) {
  const { data: center, error } = await supabase.from('mediation_centers').select('*').eq('id', id).single();
  if (error || !center) throw error || new Error('ไม่พบข้อมูลศูนย์');

  const m = center as MasterCenter;
  const rowkey = m.legacy_rowkey || '__none__';

  const [commRes, assRes, accRes] = await Promise.all([
    supabase
      .from('mediation_center_committees')
      .select('*')
      .or(`center_id.eq.${m.id},legacy_center_key.eq.${rowkey}`)
      .order('term_status', { ascending: true })
      .order('first_name', { ascending: true }),
    supabase
      .from('mediation_center_assessments')
      .select('*')
      .or(`center_id.eq.${m.id},legacy_center_key.eq.${rowkey},center_code.eq.${m.center_code}`)
      .order('created_at', { ascending: false }),
    supabase
      .from('app_user_profiles')
      .select('id, unit_code, email, status, phone')
      .or(`center_code.eq.${m.center_code},legacy_center_key.eq.${rowkey}`)
      .maybeSingle(),
  ]);

  return {
    center: m,
    committees: (commRes.data as CenterCommittee[]) || [],
    assessments: (assRes.data as CenterAssessment[]) || [],
    account: (accRes.data as LinkedCenterAccount | null) || null,
  };
}

export async function saveMasterCenter(payload: Partial<MasterCenter>, id?: string) {
  const clean = { ...payload, updated_at: new Date().toISOString() };
  if (id) {
    const { data, error } = await supabase.from('mediation_centers').update(clean).eq('id', id).select().single();
    if (error) throw error;
    return data as MasterCenter;
  }
  const { data, error } = await supabase.from('mediation_centers').insert([clean]).select().single();
  if (error) throw error;
  return data as MasterCenter;
}

export async function saveCommitteeMember(payload: Partial<CenterCommittee>, id?: string) {
  const clean = { ...payload, updated_at: new Date().toISOString() };
  if (id) {
    const { error } = await supabase.from('mediation_center_committees').update(clean).eq('id', id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('mediation_center_committees').insert([clean]);
  if (error) throw error;
}

export async function saveCenterAssessment(payload: Partial<CenterAssessment>, id?: string) {
  const clean = { ...payload, updated_at: new Date().toISOString() };
  if (id) {
    const { error } = await supabase.from('mediation_center_assessments').update(clean).eq('id', id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from('mediation_center_assessments').insert([clean]);
  if (error) throw error;
}

export async function fetchAllAssessmentsPage(opts: {
  page: number;
  pageSize: number;
  type: 'establishment' | 'annual';
  fiscalYear?: string;
  province?: string;
  grade?: string;
  search?: string;
}) {
  let q = supabase
    .from('mediation_center_assessments')
    .select('*', { count: 'exact' })
    .eq('assessment_type', opts.type);

  if (opts.fiscalYear) q = q.eq('fiscal_year', opts.fiscalYear);
  if (opts.province) q = q.eq('province', opts.province);
  if (opts.grade) q = q.eq('grade_tier', opts.grade);
  const term = (opts.search || '').trim();
  if (term) q = q.or(`center_name.ilike.%${term}%,center_code.ilike.%${term}%,district.ilike.%${term}%`);

  const from = (opts.page - 1) * opts.pageSize;
  const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, from + opts.pageSize - 1);
  if (error) throw error;
  return { rows: (data as CenterAssessment[]) || [], count: count || 0 };
}

export async function fetchCommitteesPage(opts: {
  page: number;
  pageSize: number;
  province?: string;
  trainedOnly?: boolean;
  search?: string;
}) {
  let q = supabase
    .from('mediation_center_committees')
    .select('id, center_id, title, first_name, last_name, committee_role, term_status, district, province, certificate_no', {
      count: 'exact',
    });
  if (opts.province) q = q.eq('province', opts.province);
  if (opts.trainedOnly) q = q.or('is_trained_mediator.eq.true,is_trained_center_committee.eq.true');
  const term = (opts.search || '').trim();
  if (term) {
    q = q.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,certificate_no.ilike.%${term}%,district.ilike.%${term}%`);
  }
  const from = (opts.page - 1) * opts.pageSize;
  const { data, count, error } = await q.order('first_name', { ascending: true }).range(from, from + opts.pageSize - 1);
  if (error) throw error;
  return { rows: (data as CenterCommittee[]) || [], count: count || 0 };
}
