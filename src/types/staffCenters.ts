import type { DomainDef } from '@/config/centerStandards';
import type { VenueCategory } from '@/config/venueOptions';

export interface StagedCommitteeChange {
  id: string;
  full_name: string;
  orig_role: string;
  orig_status: 'active' | 'expired';
  committee_role: string;
  term_status: 'active' | 'expired';
}

export interface StagedNewCommitteeMember {
  temp_id: string;
  citizen_id: string;
  title: string;
  first_name: string;
  last_name: string;
  committee_role: string;
  phone: string;
  email?: string;
  social_position?: string;
  address_no?: string;
  moo?: string;
  village_or_building?: string;
  road_soi?: string;
  subdistrict?: string;
  district?: string;
  province?: string;
  postcode?: string;
  is_trained_mediator: boolean;
  certificate_no: string;
  training_batch: string;
  training_organizer?: string;
}

export type OrderBatchType = 'establishment' | 'amendment' | 'extension' | 'termination';

export interface PendingExtensionData {
  reason?: string;
  legacy_queue_code?: string;
  selected_member_ids?: string[];
  expire_unselected?: boolean;
  changes?: StagedCommitteeChange[];
  new_members?: StagedNewCommitteeMember[];
  staged_at?: string;
  staged_by?: string | null;
  staged_by_name?: string | null;
}

export interface PendingTerminationData {
  reason?: string;
  legacy_queue_code?: string;
  disable_accounts?: boolean;
  expire_committees?: boolean;
  staged_at?: string;
  staged_by?: string | null;
  staged_by_name?: string | null;
}

export interface PendingAmendmentData {
  reason: string;
  legacy_queue_code?: string;
  staged_at: string;
  staged_by?: string | null;
  staged_by_name?: string | null;
  changes: StagedCommitteeChange[];
  new_members: StagedNewCommitteeMember[];
}

export interface MasterCenter {
  id: string;
  fiscal_year: string;
  center_code: string;
  name: string;
  type: string;
  province: string;
  district: string;
  subdistrict: string;
  region: string;
  coordinator_name: string | null;
  phone: string | null;
  email?: string | null;
  mediators_count: number;
  status: string | null;
  legacy_rowkey: string | null;
  abbreviation: string | null;
  center_type_current: string | null;
  venue_type?: string | null;
  organization_type?: string | null;
  address_no: string | null;
  moo: string | null;
  village_or_building: string | null;
  road_soi: string | null;
  postcode: string | null;
  area_code?: string | null;
  province_abbr?: string | null;
  center_seq?: string | null;
  has_signboard: string | null;
  has_photo: string | null;
  photo_url: string | null;
  order_pdf_url?: string | null;
  latitude: number | null;
  longitude: number | null;
  raw_lat_long: string | null;
  registration_batch_no?: string | null;
  owner_ref_code?: string | null;
  committee_verified_at?: string | null;
  draft_registration_batch_id?: string | null;
  draft_amendment_batch_id?: string | null;
  has_pending_amendment?: boolean;
  pending_amendment_data?: PendingAmendmentData | null;
  has_pending_extension?: boolean;
  pending_extension_data?: PendingExtensionData | null;
  draft_extension_batch_id?: string | null;
  has_pending_termination?: boolean;
  pending_termination_data?: PendingTerminationData | null;
  draft_termination_batch_id?: string | null;
  order_no: string | null;
  order_year: string | null;
  order_date_day: string | null;
  order_date_month: string | null;
  order_date_year: string | null;
  co_applicants_count?: number | null;
  application_day: string | null;
  application_month: string | null;
  application_year: string | null;
  has_score: boolean;
  has_qualification: boolean;
  is_score_passed: boolean;
  termination_order_no: string | null;
  termination_order_year: string | null;
  termination_date: string | null;
  current_term_end_date?: string | null;
  notes: string | null;
}

export interface CenterCommittee {
  id: string;
  legacy_committee_key: string | null;
  legacy_center_key: string | null;
  center_id: string | null;
  citizen_id: string | null;
  title: string | null;
  first_name: string;
  last_name: string;
  ethnicity?: string | null;
  nationality?: string | null;
  address_no?: string | null;
  moo?: string | null;
  road_soi?: string | null;
  postcode?: string | null;
  province: string | null;
  district: string | null;
  subdistrict: string | null;
  phone: string | null;
  email: string | null;
  photo_url?: string | null;
  is_establishment_applicant: boolean;
  is_trained_mediator: boolean;
  is_trained_center_committee: boolean;
  training_batch: string | null;
  training_organizer?: string | null;
  certificate_no: string | null;
  social_position: string | null;
  committee_role: string;
  term_status: string;
  is_competent: boolean;
  has_no_imprisonment: boolean;
  is_verified?: boolean;
  auth_user_id?: string | null;
  pdpa_accepted_at?: string | null;
  term_start_date?: string | null;
  term_end_date?: string | null;
  order_no: string | null;
  order_year: string | null;
  extension_order_no: string | null;
  extension_order_year: string | null;
  amendment_order_no: string | null;
  amendment_order_year: string | null;
  order_history?: CommitteeOrderHistoryEntry[] | null;
}

export interface CommitteeOrderHistoryEntry {
  type: 'establishment' | 'amendment' | 'extension' | 'termination';
  order_no: string;
  order_year: string;
  signed_date?: string | null;
  effective_start_date?: string | null;
  effective_end_date?: string | null;
  role?: string | null;
  status?: string | null;
  action?: string | null;
}

export interface CenterAssessment {
  id: string;
  legacy_assessment_key: string | null;
  legacy_center_key: string | null;
  center_code: string | null;
  center_id: string | null;
  assessment_type: 'establishment' | 'annual';
  center_name: string | null;
  province: string | null;
  district: string | null;
  subdistrict: string | null;
  fiscal_year: string | null;
  assessment_result: string | null;
  grade_tier: string | null;
  raw_data?: Record<string, any> | null;
  created_at: string;
}

export interface StaffCentersSummary {
  totalCenters: number;
  pendingCenters: number;
  pendingStep1Centers: number;
  pendingStep2Centers: number;
  readyCenters: number;
  activeCenters: number;
  pendingAmendmentCenters: number;
  pendingExtensionCenters?: number;
  pendingTerminationCenters?: number;
  terminatedCenters: number;
  totalCommittees: number;
  trainedCommittees: number;
  establishmentAssessments: number;
  annualAssessments: number;
}

export interface LinkedCenterAccount {
  id: string;
  unit_code: string;
  email: string;
  status: string;
  phone: string | null;
}

export interface GradeTierRule {
  minScore: number;
  label: string;
}

export interface RegistrySettings {
  committee_quota: number;
  pass_threshold: number;
  verify_link_ttl_minutes: number;
  lock_past_assessments: boolean;
  registrar_name: string;
  registrar_position_1: string;
  registrar_position_2: string;
  default_term_years: number;
  required_roles: string[];
  grade_tiers: GradeTierRule[];
  venue_categories: VenueCategory[];
  establishment_domains: DomainDef[];
  annual_domains: DomainDef[];
}

export interface RegistryAuditLog {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  center_id: string | null;
  center_code: string | null;
  province: string | null;
  summary: string;
  metadata?: Record<string, any> | null;
  created_at: string;
}

export interface CenterOrderRecord {
  id: string;
  center_id: string;
  center_code: string | null;
  province: string | null;
  order_type: 'establishment' | 'amendment' | 'extension' | 'termination' | 'reactivation';
  batch_no?: string | null;
  order_no: string;
  order_year: string;
  signed_date: string | null;
  effective_start_date: string | null;
  effective_end_date: string | null;
  reason: string | null;
  summary: string | null;
  pdf_url: string | null;
  affected_count: number;
  source?: string | null;
  round_no?: number | null;
  member_snapshot?: {
    renewed?: string[];
    added?: string[];
    changed?: string[];
    expired?: string[];
  } | null;
  created_by_name: string | null;
  created_at: string;
}

export interface AnnualProvinceRow {
  province: string;
  registered_count: number;
  evaluated_count: number;
  pending_count: number;
  grade_a: number;
  grade_b: number;
  grade_c: number;
  grade_d: number;
  grade_e: number;
  other_count: number;
}

export interface AnnualAssessmentSummary {
  registeredCenters: number;
  evaluatedActiveCenters: number;
  pendingActiveCenters: number;
  newCentersExcluded?: number;
  yutiExcludedCenters?: number;
  totalAssessmentRecords: number;
  passedCount: number;
  needsImprovementCount: number;
  notReadyCount: number;
  gradeBreakdown: { grade: string; count: number }[];
  provinceBreakdown: AnnualProvinceRow[];
}

export interface OrderBatchRecord {
  id: string;
  batch_type: OrderBatchType;
  title: string;
  batch_status: 'draft' | 'submitted' | 'signed' | 'cancelled';
  batch_no: string | null;
  batch_year: string | null;
  order_no: string | null;
  order_year: string | null;
  signed_date: string | null;
  pdf_url: string | null;
  notes: string | null;
  created_by_name: string | null;
  created_at: string;
  centers: MasterCenter[];
}

export interface RegisteredOrderGroup {
  announcement_no: string;
  announcement_year: string;
  committee_order_no: string | null;
  committee_order_year: string | null;
  center_count: number;
  province_count: number;
  signed_date_label: string | null;
  pdf_url: string | null;
}

export interface ExpiringExtensionCenterRow {
  id: string;
  center_code: string;
  name: string;
  province: string;
  district: string;
  subdistrict: string;
  phone: string | null;
  order_no: string | null;
  order_year: string | null;
  active_members: number;
  affected_members: number;
  earliest_term_end: string | null;
}
