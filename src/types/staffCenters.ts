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
  has_signboard: string | null;
  has_photo: string | null;
  photo_url: string | null;
  latitude: number | null;
  longitude: number | null;
  raw_lat_long: string | null;
  order_no: string | null;
  order_year: string | null;
  order_date_day: string | null;
  order_date_month: string | null;
  order_date_year: string | null;
  area_code?: string | null;
  province_abbr?: string | null;
  center_seq?: string | null;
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
  order_no: string | null;
  order_year: string | null;
  extension_order_no: string | null;
  extension_order_year: string | null;
  amendment_order_no: string | null;
  amendment_order_year: string | null;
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
  activeCenters: number;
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
