import { supabase } from '@/lib/supabase';
import { TRAINING_DEMO_COMMITTEE_IDS, TRAINING_DEMO_UNIT_CODE } from '@/config/trainingDemoCenter';
import { isTrainingEnv } from '@/utils/env';
import {
  checkCenterReadiness,
  isPendingCenterStatus,
  isReadyCenterStatus,
} from '@/config/centerStandards';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import type {
  AnnualAssessmentSummary,
  CenterAssessment,
  CenterCommittee,
  CenterOrderRecord,
  ExpiringExtensionCenterRow,
  LinkedCenterAccount,
  MasterCenter,
  RegisteredOrderGroup,
  RegistryAuditLog,
  StaffCentersSummary,
} from '@/types/staffCenters';

export function sanitizeSearchTerm(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/[,()"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type CenterListStatusFilter =
  | 'all'
  | 'active'
  | 'terminated'
  | 'pending'
  | 'pending_step1'
  | 'pending_step2'
  | 'ready'
  | 'registered'
  | 'pending_amendment';

const COMMITTEE_SAFE_COLUMNS =
  'id, legacy_committee_key, legacy_center_key, center_id, title, first_name, last_name, ethnicity, nationality, address_no, moo, road_soi, postcode, province, district, subdistrict, phone, email, is_establishment_applicant, is_trained_mediator, is_trained_center_committee, training_batch, training_organizer, certificate_no, social_position, committee_role, term_status, term_start_date, term_end_date, pdpa_accepted_at, is_competent, has_no_imprisonment, is_verified, auth_user_id, order_no, order_year, extension_order_no, extension_order_year, amendment_order_no, amendment_order_year';
const COMMITTEE_DETAIL_COLUMNS = `${COMMITTEE_SAFE_COLUMNS}, photo_url, order_history`;

export async function fetchStaffCentersSummary(): Promise<StaffCentersSummary> {
  if (isTrainingEnv()) {
    const excludeIds = `(${TRAINING_DEMO_COMMITTEE_IDS.join(',')})`;
    const [
      totalC,
      pendingC,
      pendingStep1C,
      pendingStep2C,
      readyC,
      activeC,
      amendC,
      extC,
      termQueueC,
      termC,
      totalComm,
      trainedComm,
      estAss,
      annAss,
    ] = await Promise.all([
      supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
      applyCenterStatusFilter(
        supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
        'pending'
      ),
      applyCenterStatusFilter(
        supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
        'pending_step1'
      ),
      applyCenterStatusFilter(
        supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
        'pending_step2'
      ),
      applyCenterStatusFilter(
        supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
        'ready'
      ),
      applyCenterStatusFilter(
        supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
        'registered'
      ),
      applyCenterStatusFilter(
        supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
        'pending_amendment'
      ),
      supabase
        .from('mediation_centers')
        .select('id', { count: 'exact', head: true })
        .neq('center_code', TRAINING_DEMO_UNIT_CODE)
        .eq('has_pending_extension', true)
        .neq('status', 'ยุติ')
        .or('termination_order_no.is.null,termination_order_no.eq.'),
      supabase
        .from('mediation_centers')
        .select('id', { count: 'exact', head: true })
        .neq('center_code', TRAINING_DEMO_UNIT_CODE)
        .eq('has_pending_termination', true)
        .neq('status', 'ยุติ')
        .or('termination_order_no.is.null,termination_order_no.eq.'),
      applyCenterStatusFilter(
        supabase.from('mediation_centers').select('id', { count: 'exact', head: true }).neq('center_code', TRAINING_DEMO_UNIT_CODE),
        'terminated'
      ),
      supabase.from('mediation_center_committees').select('id', { count: 'exact', head: true }).not('id', 'in', excludeIds),
      supabase.from('mediation_center_committees').select('id', { count: 'exact', head: true }).not('id', 'in', excludeIds).or('is_trained_mediator.eq.true,is_trained_center_committee.eq.true'),
      supabase.from('mediation_center_assessments').select('id', { count: 'exact', head: true }).eq('assessment_type', 'establishment').neq('center_code', TRAINING_DEMO_UNIT_CODE),
      supabase.from('mediation_center_assessments').select('id', { count: 'exact', head: true }).eq('assessment_type', 'annual').neq('center_code', TRAINING_DEMO_UNIT_CODE),
    ]);
    return {
      totalCenters: totalC.count || 0,
      pendingCenters: pendingC.count || 0,
      pendingStep1Centers: pendingStep1C.count || 0,
      pendingStep2Centers: pendingStep2C.count || 0,
      readyCenters: readyC.count || 0,
      activeCenters: activeC.count || 0,
      pendingAmendmentCenters: amendC.count || 0,
      pendingExtensionCenters: extC.count || 0,
      pendingTerminationCenters: termQueueC.count || 0,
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
    pendingCenters: Number(d.pendingCenters) || 0,
    pendingStep1Centers: Number(d.pendingStep1Centers) || 0,
    pendingStep2Centers: Number(d.pendingStep2Centers) || 0,
    readyCenters: Number(d.readyCenters) || 0,
    activeCenters: Number(d.activeCenters) || 0,
    pendingAmendmentCenters: Number(d.pendingAmendmentCenters) || 0,
    pendingExtensionCenters: Number(d.pendingExtensionCenters) || 0,
    pendingTerminationCenters: Number(d.pendingTerminationCenters) || 0,
    terminatedCenters: Number(d.terminatedCenters) || 0,
    totalCommittees: Number(d.totalCommittees) || 0,
    trainedCommittees: Number(d.trainedCommittees) || 0,
    establishmentAssessments: Number(d.establishmentAssessments) || 0,
    annualAssessments: Number(d.annualAssessments) || 0,
  };
}

export function applyCenterStatusFilter(q: any, statusFilter?: CenterListStatusFilter) {
  if (statusFilter === 'active') {
    return q.or('termination_order_no.is.null,termination_order_no.eq.,termination_order_no.like.-%').neq('status', 'ยุติ');
  }
  if (statusFilter === 'pending') {
    return q
      .in('status', ['รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น'])
      .or('termination_order_no.is.null,termination_order_no.eq.');
  }
  if (statusFilter === 'pending_step1') {
    return q
      .in('status', ['รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น'])
      .or('termination_order_no.is.null,termination_order_no.eq.')
      .or('has_qualification.eq.false,committee_verified_at.is.null');
  }
  if (statusFilter === 'pending_step2') {
    return q
      .in('status', ['รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น'])
      .or('termination_order_no.is.null,termination_order_no.eq.')
      .eq('has_qualification', true)
      .not('committee_verified_at', 'is', null);
  }
  if (statusFilter === 'ready') {
    return q
      .in('status', ['พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง'])
      .eq('has_qualification', true)
      .eq('is_score_passed', true)
      .not('committee_verified_at', 'is', null)
      .or('termination_order_no.is.null,termination_order_no.eq.');
  }
  if (statusFilter === 'registered') {
    return q
      .or('termination_order_no.is.null,termination_order_no.eq.,termination_order_no.like.-%')
      .not('status', 'in', '("รอตรวจตั้ง","ขาดคำขอ","ไม่พร้อมขึ้น","พร้อมขึ้นทะเบียน","พร้อมจัดตั้ง","ยุติ")');
  }
  if (statusFilter === 'pending_amendment') {
    return q
      .or('termination_order_no.is.null,termination_order_no.eq.')
      .neq('status', 'ยุติ')
      .eq('has_pending_amendment', true);
  }
  if (statusFilter === 'terminated') {
    return q.or('status.eq.ยุติ,and(termination_order_no.not.is.null,termination_order_no.neq.,termination_order_no.not.like.-%)');
  }
  return q;
}

export async function fetchMasterCentersPage(opts: {
  page: number;
  pageSize: number;
  search?: string;
  province?: string;
  statusFilter?: CenterListStatusFilter;
  typeFilter?: string;
}) {
  let q = supabase
    .from('mediation_centers')
    .select(
      'id, center_code, name, province, district, subdistrict, phone, status, registration_batch_no, owner_ref_code, committee_verified_at, has_qualification, has_score, is_score_passed, has_pending_amendment, pending_amendment_data, has_pending_extension, has_pending_termination, order_no, order_year, termination_order_no',
      { count: 'exact' }
    );
  if (isTrainingEnv()) {
    q = q.neq('center_code', TRAINING_DEMO_UNIT_CODE);
  }
  const term = sanitizeSearchTerm(opts.search);
  if (term) {
    q = q.or(`name.ilike.%${term}%,center_code.ilike.%${term}%,subdistrict.ilike.%${term}%,district.ilike.%${term}%,province.ilike.%${term}%,order_no.ilike.%${term}%`);
  }
  if (opts.province) q = q.eq('province', opts.province);
  q = applyCenterStatusFilter(q, opts.statusFilter);
  if (opts.typeFilter) q = q.ilike('center_type_current', `%${opts.typeFilter}%`);

  const from = (opts.page - 1) * opts.pageSize;
  const { data, count, error } = await q
    .order('province', { ascending: true })
    .order('center_code', { ascending: true })
    .range(from, from + opts.pageSize - 1);

  if (error) throw error;
  return { rows: (data as MasterCenter[]) || [], count: count || 0 };
}

export async function fetchAllReadyCenters(province?: string): Promise<MasterCenter[]> {
  let q = supabase
    .from('mediation_centers')
    .select('id, center_code, name, owner_ref_code, venue_type, organization_type, address_no, moo, village_or_building, road_soi, province, district, subdistrict, postcode, phone, status, termination_order_no')
    .in('status', ['พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง'])
    .eq('is_score_passed', true)
    .eq('has_qualification', true)
    .not('committee_verified_at', 'is', null)
    .or('termination_order_no.is.null,termination_order_no.eq.')
    .order('province', { ascending: true })
    .order('center_code', { ascending: true })
    .limit(1000);
  if (isTrainingEnv()) q = q.neq('center_code', TRAINING_DEMO_UNIT_CODE);
  if (province) q = q.eq('province', province);
  const { data, error } = await q;
  if (error) throw error;
  return (data as MasterCenter[]) || [];
}

export async function fetchAllPendingAmendmentCenters(province?: string): Promise<MasterCenter[]> {
  let q = supabase
    .from('mediation_centers')
    .select('id, center_code, name, owner_ref_code, province, district, subdistrict, phone, status, has_pending_amendment, pending_amendment_data, termination_order_no')
    .eq('has_pending_amendment', true)
    .or('termination_order_no.is.null,termination_order_no.eq.')
    .neq('status', 'ยุติ')
    .order('province', { ascending: true })
    .order('center_code', { ascending: true })
    .limit(500);
  if (isTrainingEnv()) q = q.neq('center_code', TRAINING_DEMO_UNIT_CODE);
  if (province) q = q.eq('province', province);
  const { data, error } = await q;
  if (error) throw error;
  return (data as MasterCenter[]) || [];
}

export async function fetchMasterCenterDetail(id: string) {
  const { data: center, error } = await supabase.from('mediation_centers').select('*').eq('id', id).single();
  if (error || !center) throw error || new Error('ไม่พบข้อมูลศูนย์');

  const m = center as MasterCenter;
  const rowkey = sanitizeSearchTerm(m.legacy_rowkey) || '__none__';
  const safeCode = sanitizeSearchTerm(m.center_code) || '__none__';

  const [commRes, assRes, accRes, ordRes] = await Promise.all([
    supabase
      .from('mediation_center_committees')
      .select(COMMITTEE_DETAIL_COLUMNS)
      .or(`center_id.eq.${m.id},legacy_center_key.eq.${rowkey}`)
      .neq('term_status', 'deleted')
      .order('term_status', { ascending: true })
      .order('first_name', { ascending: true }),
    supabase
      .from('mediation_center_assessments')
      .select('*')
      .or(`center_id.eq.${m.id},legacy_center_key.eq.${rowkey},center_code.eq.${safeCode}`)
      .order('created_at', { ascending: false }),
    supabase
      .from('app_user_profiles')
      .select('id, unit_code, email, status, phone')
      .not('unit_code', 'like', 'CM-%')
      .or(`center_code.eq.${safeCode},unit_code.eq.${safeCode},legacy_center_key.eq.${rowkey}`)
      .limit(1)
      .maybeSingle(),
    supabase
      .from('mediation_center_orders')
      .select('*')
      .eq('center_id', m.id)
      .order('signed_date', { ascending: false, nullsFirst: false })
      .order('effective_start_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  return {
    center: m,
    committees: (commRes.data as CenterCommittee[]) || [],
    assessments: (assRes.data as CenterAssessment[]) || [],
    account: (accRes.data as LinkedCenterAccount | null) || null,
    orders: (ordRes.data as CenterOrderRecord[]) || [],
  };
}

export async function verifyAllCenterCommittees(centerId: string, committees: CenterCommittee[]) {
  const nowIso = new Date().toISOString();
  const activeIds = committees
    .filter((c) => c.term_status !== 'deleted' && c.term_status !== 'expired')
    .map((c) => c.id);
  if (activeIds.length > 0) {
    const { error: cmErr } = await supabase
      .from('mediation_center_committees')
      .update({ is_verified: true, updated_at: nowIso })
      .in('id', activeIds);
    if (cmErr) throw cmErr;
  }
  const { error: cErr } = await supabase
    .from('mediation_centers')
    .update({ committee_verified_at: nowIso, updated_at: nowIso })
    .eq('id', centerId);
  if (cErr) throw cErr;
}

export async function syncCenterReadinessStatus(centerId: string): Promise<{ promoted: boolean; demoted: boolean; newStatus?: string }> {
  const [{ center, committees, assessments }, settings] = await Promise.all([
    fetchMasterCenterDetail(centerId),
    fetchRegistrySettings(),
  ]);

  const terminated =
    (Boolean(center.termination_order_no?.trim()) && !String(center.termination_order_no).trim().startsWith('-')) ||
    center.status === 'ยุติ';
  if (terminated) return { promoted: false, demoted: false };

  const readiness = checkCenterReadiness(
    center,
    committees,
    settings.committee_quota,
    assessments,
    settings.pass_threshold
  );

  const activeComms = committees.filter((c) => c.term_status !== 'deleted' && c.term_status !== 'expired');
  const allMembersVerified = activeComms.length > 0 && activeComms.every((c) => Boolean(c.is_verified));
  const nextVerifiedAt = !readiness.isQualificationReady
    ? null
    : center.committee_verified_at || (allMembersVerified ? new Date().toISOString() : null);

  const fullReady = readiness.isReady && Boolean(nextVerifiedAt);
  const shouldPromote = isPendingCenterStatus(center.status) && fullReady;
  const shouldDemote = isReadyCenterStatus(center.status) && !fullReady;
  const nextStatus = shouldPromote ? 'พร้อมขึ้นทะเบียน' : shouldDemote ? 'รอตรวจตั้ง' : center.status;

  await supabase
    .from('mediation_centers')
    .update({
      has_qualification: readiness.isQualificationReady,
      has_score: readiness.hasEstScore,
      is_score_passed: readiness.isEstPassed,
      committee_verified_at: nextVerifiedAt,
      ...(shouldPromote ? { status: 'พร้อมขึ้นทะเบียน' } : {}),
      ...(shouldDemote ? { status: 'รอตรวจตั้ง', draft_registration_batch_id: null } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', centerId);

  return { promoted: shouldPromote, demoted: shouldDemote, newStatus: nextStatus || undefined };
}

export async function saveMasterCenter(payload: Partial<MasterCenter>, id?: string) {
  const { current_term_end_date: _cte, ...rest } = payload;
  const clean = { ...rest, updated_at: new Date().toISOString() };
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
  const { order_history: _oh, ...rest } = payload;
  const clean = { ...rest, updated_at: new Date().toISOString() };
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

export async function deleteCenterAssessment(id: string) {
  const { error } = await supabase.from('mediation_center_assessments').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchRegistryAuditLogs(opts: {
  page: number;
  pageSize: number;
  centerId?: string;
  action?: string;
  search?: string;
}) {
  let q = supabase
    .from('app_registry_audit_logs')
    .select('id, actor_id, actor_name, actor_role, action, entity_type, entity_id, center_id, center_code, province, summary, metadata, created_at', {
      count: 'exact',
    });

  if (opts.centerId) q = q.eq('center_id', opts.centerId);
  if (opts.action) q = q.eq('action', opts.action);
  const term = sanitizeSearchTerm(opts.search);
  if (term) {
    q = q.or(`summary.ilike.%${term}%,actor_name.ilike.%${term}%,center_code.ilike.%${term}%,province.ilike.%${term}%`);
  }

  const from = (opts.page - 1) * opts.pageSize;
  const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, from + opts.pageSize - 1);
  if (error) throw error;
  return { rows: (data as RegistryAuditLog[]) || [], count: count || 0 };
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
    .select('id, center_id, center_code, center_name, province, district, subdistrict, assessment_type, fiscal_year, grade_tier, assessment_result, created_at', { count: 'exact' })
    .eq('assessment_type', opts.type);

  if (opts.fiscalYear) q = q.eq('fiscal_year', opts.fiscalYear);
  if (opts.province) q = q.eq('province', opts.province);
  if (opts.grade) q = q.eq('grade_tier', opts.grade);
  const term = sanitizeSearchTerm(opts.search);
  if (term) q = q.or(`center_name.ilike.%${term}%,center_code.ilike.%${term}%,district.ilike.%${term}%`);

  const from = (opts.page - 1) * opts.pageSize;
  const { data, count, error } = await q.order('created_at', { ascending: false }).range(from, from + opts.pageSize - 1);
  if (error) throw error;
  return { rows: (data as CenterAssessment[]) || [], count: count || 0 };
}

export async function fetchAnnualAssessmentSummary(fiscalYear: string, province = ''): Promise<AnnualAssessmentSummary> {
  const { data, error } = await supabase.rpc('get_annual_assessment_summary_rpc', {
    p_fiscal_year: fiscalYear || '',
    p_province: province || '',
  });
  if (error) throw error;
  const d = (data || {}) as Record<string, any>;
  return {
    registeredCenters: Number(d.registeredCenters) || 0,
    evaluatedActiveCenters: Number(d.evaluatedActiveCenters) || 0,
    pendingActiveCenters: Number(d.pendingActiveCenters) || 0,
    newCentersExcluded: Number(d.newCentersExcluded) || 0,
    yutiExcludedCenters: Number(d.yutiExcludedCenters) || 0,
    totalAssessmentRecords: Number(d.totalAssessmentRecords) || 0,
    passedCount: Number(d.passedCount) || 0,
    needsImprovementCount: Number(d.needsImprovementCount) || 0,
    notReadyCount: Number(d.notReadyCount) || 0,
    gradeBreakdown: Array.isArray(d.gradeBreakdown) ? d.gradeBreakdown : [],
    provinceBreakdown: Array.isArray(d.provinceBreakdown) ? d.provinceBreakdown : [],
  };
}

export async function fetchUnevaluatedAnnualCenters(opts: {
  fiscalYear: string;
  province?: string;
  search?: string;
  page: number;
  pageSize: number;
}) {
  const { data, error } = await supabase.rpc('get_unevaluated_annual_centers_rpc', {
    p_fiscal_year: opts.fiscalYear,
    p_province: opts.province || '',
    p_search: sanitizeSearchTerm(opts.search),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw error;
  const d = (data || {}) as { total?: number; rows?: MasterCenter[] };
  return { rows: d.rows || [], count: Number(d.total) || 0 };
}

export type CommitteeTermStatusFilter = '' | 'active' | 'expired' | 'expiring_90d' | 'past_due';

export function applyCommitteeFilters(
  q: any,
  opts: {
    province?: string;
    trainedOnly?: boolean;
    termStatus?: CommitteeTermStatusFilter;
    search?: string;
  }
) {
  let query = q.neq('term_status', 'deleted').neq('first_name', '-');
  if (opts.province) query = query.eq('province', opts.province);
  if (opts.trainedOnly) query = query.or('is_trained_mediator.eq.true,is_trained_center_committee.eq.true');
  if (opts.termStatus === 'active') query = query.neq('term_status', 'expired');
  if (opts.termStatus === 'expired') query = query.eq('term_status', 'expired');
  if (opts.termStatus === 'expiring_90d') {
    const today = new Date().toISOString().slice(0, 10);
    const in90d = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    query = query.neq('term_status', 'expired').gte('term_end_date', today).lte('term_end_date', in90d);
  }
  if (opts.termStatus === 'past_due') {
    const today = new Date().toISOString().slice(0, 10);
    query = query.neq('term_status', 'expired').lt('term_end_date', today);
  }
  const term = sanitizeSearchTerm(opts.search);
  if (term) {
    query = query.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,certificate_no.ilike.%${term}%,district.ilike.%${term}%`);
  }
  return query;
}

export async function fetchCommitteesPage(opts: {
  page: number;
  pageSize: number;
  province?: string;
  trainedOnly?: boolean;
  termStatus?: CommitteeTermStatusFilter;
  search?: string;
}) {
  const q = applyCommitteeFilters(
    supabase
      .from('mediation_center_committees')
      .select('id, center_id, title, first_name, last_name, committee_role, term_status, term_end_date, extension_order_no, extension_order_year, district, province, phone, certificate_no, training_batch', {
        count: 'exact',
      }),
    opts
  );
  const from = (opts.page - 1) * opts.pageSize;
  const { data, count, error } = await q
    .order('first_name', { ascending: true })
    .order('id', { ascending: true })
    .range(from, from + opts.pageSize - 1);
  if (error) throw error;
  return { rows: (data as CenterCommittee[]) || [], count: count || 0 };
}

export async function fetchRegisteredOrderGroups(opts: {
  year?: string;
  province?: string;
  search?: string;
}): Promise<{ years: string[]; groups: RegisteredOrderGroup[] }> {
  const { data, error } = await supabase.rpc('get_registered_order_groups_rpc', {
    p_year: opts.year || '',
    p_province: opts.province || '',
    p_search: sanitizeSearchTerm(opts.search),
  });
  if (error) throw error;
  const d = (data || {}) as { years?: string[]; groups?: RegisteredOrderGroup[] };
  return {
    years: Array.isArray(d.years) ? d.years : [],
    groups: Array.isArray(d.groups) ? d.groups : [],
  };
}

export async function fetchCentersByAnnouncementOrder(
  announcementNo: string,
  announcementYear: string,
  province?: string
): Promise<MasterCenter[]> {
  let q = supabase
    .from('mediation_centers')
    .select(
      'id, center_code, name, owner_ref_code, venue_type, organization_type, address_no, moo, village_or_building, road_soi, province, district, subdistrict, postcode, phone, status, order_no, order_year, order_date_day, order_date_month, order_date_year, order_pdf_url, registration_batch_no'
    )
    .eq('order_no', announcementNo)
    .or('termination_order_no.is.null,termination_order_no.eq.')
    .not('status', 'in', '("รอตรวจตั้ง","ขาดคำขอ","ไม่พร้อมขึ้น","พร้อมขึ้นทะเบียน","พร้อมจัดตั้ง","ยุติ")')
    .order('province', { ascending: true })
    .order('center_code', { ascending: true })
    .limit(500);

  if (announcementYear) q = q.eq('order_year', announcementYear);
  if (province) q = q.eq('province', province);

  const { data, error } = await q;
  if (error) throw error;
  return (data as MasterCenter[]) || [];
}

export async function fetchExpiringExtensionCenters(opts: {
  mode: 'expiring_90d' | 'past_due';
  province?: string;
  search?: string;
  page: number;
  pageSize: number;
}): Promise<{
  expiring90dCenters: number;
  pastDueCenters: number;
  total: number;
  rows: ExpiringExtensionCenterRow[];
}> {
  const { data, error } = await supabase.rpc('get_expiring_extension_centers_rpc', {
    p_mode: opts.mode,
    p_province: opts.province || '',
    p_search: sanitizeSearchTerm(opts.search),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw error;
  const d = (data || {}) as Record<string, any>;
  return {
    expiring90dCenters: Number(d.expiring90dCenters) || 0,
    pastDueCenters: Number(d.pastDueCenters) || 0,
    total: Number(d.total) || 0,
    rows: Array.isArray(d.rows) ? (d.rows as ExpiringExtensionCenterRow[]) : [],
  };
}
