-- ==============================================================================
-- ไฟล์ติดตั้งตารางระบบ UMD ลงบนฐานข้อมูลฝึกอบรมร่วมกับ All_KSR (afjhwpukehmlcklvzkfa)
-- วิธีใช้: คัดลอกไฟล์นี้ทั้งหมดไปวางใน Supabase (afjhwpukehmlcklvzkfa) -> SQL Editor -> กด Run
-- ปลอดภัย 100%: ไม่ลบตารางหรือข้อมูลเดิมของ All_KSR
-- ==============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'mediation_centers') THEN
    ALTER TABLE public.mediation_centers
      ADD COLUMN IF NOT EXISTS legacy_rowkey TEXT,
      ADD COLUMN IF NOT EXISTS abbreviation TEXT DEFAULT 'ศกช.',
      ADD COLUMN IF NOT EXISTS center_type_current TEXT,
      ADD COLUMN IF NOT EXISTS center_type_original TEXT,
      ADD COLUMN IF NOT EXISTS center_type_new TEXT,
      ADD COLUMN IF NOT EXISTS address_no TEXT,
      ADD COLUMN IF NOT EXISTS moo TEXT,
      ADD COLUMN IF NOT EXISTS village_or_building TEXT,
      ADD COLUMN IF NOT EXISTS road_soi TEXT,
      ADD COLUMN IF NOT EXISTS postcode TEXT,
      ADD COLUMN IF NOT EXISTS area_code TEXT,
      ADD COLUMN IF NOT EXISTS province_abbr TEXT,
      ADD COLUMN IF NOT EXISTS center_seq TEXT,
      ADD COLUMN IF NOT EXISTS co_applicants_count INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS has_signboard TEXT,
      ADD COLUMN IF NOT EXISTS has_photo TEXT,
      ADD COLUMN IF NOT EXISTS photo_url TEXT,
      ADD COLUMN IF NOT EXISTS latitude NUMERIC(12, 8),
      ADD COLUMN IF NOT EXISTS longitude NUMERIC(12, 8),
      ADD COLUMN IF NOT EXISTS raw_lat_long TEXT,
      ADD COLUMN IF NOT EXISTS order_no TEXT,
      ADD COLUMN IF NOT EXISTS order_year TEXT,
      ADD COLUMN IF NOT EXISTS notes TEXT,
      ADD COLUMN IF NOT EXISTS venue_type TEXT,
      ADD COLUMN IF NOT EXISTS organization_type TEXT,
      ADD COLUMN IF NOT EXISTS application_day TEXT,
      ADD COLUMN IF NOT EXISTS application_month TEXT,
      ADD COLUMN IF NOT EXISTS application_year TEXT,
      ADD COLUMN IF NOT EXISTS has_score BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS has_qualification BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS order_date_day TEXT,
      ADD COLUMN IF NOT EXISTS order_date_month TEXT,
      ADD COLUMN IF NOT EXISTS order_date_year TEXT,
      ADD COLUMN IF NOT EXISTS is_score_passed BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS termination_order_no TEXT,
      ADD COLUMN IF NOT EXISTS termination_order_year TEXT,
      ADD COLUMN IF NOT EXISTS termination_date TEXT;
  END IF;
END $$;

-- ==============================================================================
-- โครงสร้างฐานข้อมูลระบบบริหารข้อมูลศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน (UMD)
-- ปฏิบัติตามกฎ Database Grouped Naming Convention (app_, mediation_, dispute_, pmo_)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ฟังก์ชันช่วยล้างคำนำหน้าจังหวัดเพื่อให้เปรียบเทียบตรงกันเสมอ
CREATE OR REPLACE FUNCTION public.normalize_province_name(prov TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(regexp_replace(regexp_replace(coalesce(trim(prov), ''), '^(จังหวัด|จ\.|จ )', ''), '[\.\s]', '', 'g'));
$$;

-- ==============================================================================
-- 1. กลุ่มสิทธิ์และความปลอดภัยของระบบ (Prefix: app_)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.app_user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  unit_code TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'subadmin', 'admin')),
  status TEXT NOT NULL DEFAULT 'เปิด' CHECK (status IN ('เปิด', 'ปิด')),
  name TEXT,
  province TEXT,
  district TEXT,
  subdistrict TEXT,
  phone TEXT,
  chairman_national_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_user_profiles_unit_code ON public.app_user_profiles(unit_code);
CREATE INDEX IF NOT EXISTS idx_app_user_profiles_province ON public.app_user_profiles(province);
CREATE INDEX IF NOT EXISTS idx_app_user_profiles_role ON public.app_user_profiles(role);

-- ฟังก์ชันตรวจสอบสิทธิ์แบบ SECURITY DEFINER เพื่อป้องกัน Infinite Recursion ใน RLS
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.app_user_profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_my_norm_province()
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.normalize_province_name(province) FROM public.app_user_profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.can_access_center(target_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    WHEN auth.uid() = target_user_id THEN true
    WHEN public.get_my_role() = 'admin' THEN true
    WHEN public.get_my_role() = 'subadmin' THEN EXISTS (
      SELECT 1 FROM public.app_user_profiles p
      WHERE p.id = target_user_id
        AND public.normalize_province_name(p.province) = public.get_my_norm_province()
    )
    ELSE false
  END;
$$;

-- ==============================================================================
-- 2. กลุ่มศูนย์ไกล่เกลี่ย กิจกรรม อบรม การประเมิน และกองทุน (Prefix: mediation_)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.mediation_meetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  meeting_date DATE,
  meeting_name TEXT NOT NULL,
  location TEXT,
  summary TEXT,
  invitation_text TEXT,
  agenda_1 TEXT,
  agenda_2 TEXT,
  agenda_3 TEXT,
  agenda_4 TEXT,
  agenda_5 TEXT,
  recorder_name TEXT,
  reporter_name TEXT,
  reporter_position TEXT,
  reporter_phone TEXT,
  source_info TEXT,
  source_contact TEXT,
  file_link TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mediation_meetings_user_date ON public.mediation_meetings(user_id, meeting_date DESC);

CREATE TABLE IF NOT EXISTS public.mediation_meeting_attendees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID NOT NULL REFERENCES public.mediation_meetings(id) ON DELETE CASCADE,
  attendee_name TEXT NOT NULL,
  position TEXT,
  phone TEXT,
  check_in_time TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mediation_meeting_attendees_meeting ON public.mediation_meeting_attendees(meeting_id);

CREATE TABLE IF NOT EXISTS public.mediation_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  activity_date DATE,
  activity_name TEXT NOT NULL,
  location TEXT,
  summary TEXT,
  file_link TEXT,
  reporter_name TEXT,
  reporter_phone TEXT,
  source_info TEXT,
  source_contact TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mediation_activities_user_date ON public.mediation_activities(user_id, activity_date DESC);

CREATE TABLE IF NOT EXISTS public.mediation_trainings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  training_date DATE,
  end_date DATE,
  training_format TEXT DEFAULT 'ออนไซต์',
  trainee_name TEXT,
  course_name TEXT NOT NULL,
  unit_training TEXT,
  location TEXT,
  summary TEXT,
  file_link TEXT,
  reporter_name TEXT,
  reporter_phone TEXT,
  source_info TEXT,
  source_contact TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mediation_trainings_user_date ON public.mediation_trainings(user_id, training_date DESC);

CREATE TABLE IF NOT EXISTS public.mediation_zero_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  month INT NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INT NOT NULL,
  reporter_name TEXT,
  reporter_position TEXT,
  reporter_phone TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mediation_zero_reports_period ON public.mediation_zero_reports(year, month, user_id);

CREATE TABLE IF NOT EXISTS public.mediation_award_settings (
  id INT PRIMARY KEY DEFAULT 1,
  target_year TEXT NOT NULL DEFAULT '2569',
  start_date DATE,
  end_date DATE,
  welcome_message TEXT,
  regulation_link TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.mediation_center_grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.app_user_profiles(id) ON DELETE SET NULL,
  unit_code TEXT NOT NULL,
  year TEXT NOT NULL,
  grade TEXT NOT NULL,
  score NUMERIC(6,2) DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(unit_code, year)
);
CREATE INDEX IF NOT EXISTS idx_mediation_center_grades_user_year ON public.mediation_center_grades(user_id, year);

CREATE TABLE IF NOT EXISTS public.mediation_self_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT NOT NULL,
  year TEXT NOT NULL,
  total_score NUMERIC(6,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Draft',
  criteria JSONB NOT NULL DEFAULT '{}'::jsonb,
  admin_feedback TEXT,
  reviewed_score NUMERIC(6,2),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, year)
);

CREATE TABLE IF NOT EXISTS public.mediation_fund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  center_name TEXT,
  project_name TEXT NOT NULL,
  proposer_name TEXT,
  proposer_type TEXT DEFAULT 'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
  office_address TEXT,
  coordinator_name TEXT,
  coordinator_phone TEXT,
  coordinator_email TEXT,
  aim TEXT,
  current_activities TEXT,
  past_achievements TEXT,
  project_character TEXT,
  rationale TEXT,
  target_group TEXT,
  target_count INT DEFAULT 100,
  location TEXT,
  event_date DATE,
  end_date DATE,
  meeting_date DATE,
  meeting_attendees TEXT,
  meeting_resolution TEXT,
  budget_request NUMERIC(15,2) DEFAULT 0,
  project_file TEXT,
  speaker_file TEXT,
  schedule JSONB DEFAULT '[]'::jsonb,
  cost_estimation JSONB DEFAULT '[]'::jsonb,
  references_info JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'รอดำเนินการ',
  feedback TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mediation_fund_requests_user ON public.mediation_fund_requests(user_id, created_at DESC);

-- ==============================================================================
-- 3. กลุ่มสำนวนคดีและข้อพิพาท (Prefix: dispute_)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.dispute_ems_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  case_no TEXT NOT NULL,
  start_date_mediation DATE,
  end_date_mediation DATE,
  case_type TEXT,
  case_status TEXT,
  value_in_dispute NUMERIC(18,2) DEFAULT 0,
  case_final TEXT,
  summary TEXT,
  file_link TEXT,
  reporter_name TEXT,
  reporter_phone TEXT,
  source_info TEXT,
  source_contact TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_dispute_ems_reports_user_end ON public.dispute_ems_reports(user_id, end_date_mediation DESC);
CREATE INDEX IF NOT EXISTS idx_dispute_ems_reports_user_start ON public.dispute_ems_reports(user_id, start_date_mediation DESC);

CREATE TABLE IF NOT EXISTS public.dispute_case_statuses (
  id SERIAL PRIMARY KEY,
  case_type TEXT NOT NULL,
  status_name TEXT NOT NULL,
  UNIQUE(case_type, status_name)
);

CREATE TABLE IF NOT EXISTS public.dispute_other_laws (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  report_date DATE,
  dispute_type TEXT NOT NULL,
  details TEXT,
  action_type TEXT,
  action_detail TEXT,
  file_link TEXT,
  reporter_name TEXT,
  reporter_phone TEXT,
  source_info TEXT,
  source_contact TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_dispute_other_laws_user_date ON public.dispute_other_laws(user_id, report_date DESC);

CREATE TABLE IF NOT EXISTS public.dispute_other_law_options (
  id SERIAL PRIMARY KEY,
  category TEXT,
  law_name TEXT NOT NULL,
  display_label TEXT UNIQUE NOT NULL
);

-- ==============================================================================
-- 4. กลุ่มบริหารแผนงานและงบประมาณของศูนย์ฯ (Prefix: pmo_)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.pmo_center_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  year TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  activities JSONB DEFAULT '[]'::jsonb,
  file_link TEXT,
  reporter_name TEXT,
  reporter_phone TEXT,
  source_info TEXT,
  source_contact TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pmo_center_plans_user_year ON public.pmo_center_plans(user_id, year DESC);

CREATE TABLE IF NOT EXISTS public.pmo_center_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_id TEXT UNIQUE,
  user_id UUID NOT NULL REFERENCES public.app_user_profiles(id) ON DELETE CASCADE,
  unit_code TEXT,
  project_name TEXT NOT NULL,
  approval_date DATE,
  end_date DATE,
  budget_amount NUMERIC(15,2) DEFAULT 0,
  actual_spent NUMERIC(15,2) DEFAULT 0,
  refund_amount NUMERIC(15,2) DEFAULT 0,
  workflow_stage TEXT DEFAULT 'ได้รับอนุมัติ/อยู่ระหว่างจัด',
  summary TEXT,
  file_link TEXT,
  reporter_name TEXT,
  reporter_phone TEXT,
  source_info TEXT,
  source_contact TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pmo_center_budgets_user_date ON public.pmo_center_budgets(user_id, approval_date DESC);

CREATE TABLE IF NOT EXISTS public.pmo_center_budget_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id UUID NOT NULL REFERENCES public.pmo_center_budgets(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT,
  estimated_amount NUMERIC(15,2) DEFAULT 0,
  actual_amount NUMERIC(15,2) DEFAULT 0,
  receipt_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pmo_center_budget_items_budget ON public.pmo_center_budget_items(budget_id);

-- ==============================================================================
-- 5. Row Level Security (RLS)
-- ==============================================================================
ALTER TABLE public.app_user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_meeting_attendees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_trainings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_zero_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_award_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_center_grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_self_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_fund_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispute_ems_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispute_case_statuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispute_other_laws ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispute_other_law_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pmo_center_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pmo_center_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pmo_center_budget_items ENABLE ROW LEVEL SECURITY;

-- นโยบายตารางโปรไฟล์
DROP POLICY IF EXISTS "profiles_select" ON public.app_user_profiles;
CREATE POLICY "profiles_select" ON public.app_user_profiles FOR SELECT USING (public.can_access_center(id));

DROP POLICY IF EXISTS "profiles_update" ON public.app_user_profiles;
CREATE POLICY "profiles_update" ON public.app_user_profiles FOR UPDATE USING (auth.uid() = id OR public.get_my_role() = 'admin');

-- นโยบายตารางข้อมูลรายศูนย์ (ใช้ can_access_center(user_id))
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'mediation_meetings', 'mediation_activities', 'mediation_trainings',
    'mediation_zero_reports', 'mediation_self_assessments', 'mediation_fund_requests',
    'dispute_ems_reports', 'dispute_other_laws', 'pmo_center_plans', 'pmo_center_budgets'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_all" ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY "%s_all" ON public.%I FOR ALL USING (public.can_access_center(user_id)) WITH CHECK (public.can_access_center(user_id))',
      t, t
    );
  END LOOP;
END $$;

-- ฟังก์ชันอ่านข้อมูลการประชุมแบบสาธารณะเฉพาะรหัสที่ระบุสำหรับหน้า QR ลงทะเบียน (ไม่เปิดอ่านตารางทั้งหมด)
CREATE OR REPLACE FUNCTION public.get_public_meeting_info(p_meeting_id UUID)
RETURNS TABLE(meeting_name TEXT, meeting_date DATE, location TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.meeting_name, m.meeting_date, m.location
  FROM public.mediation_meetings m
  WHERE m.id = p_meeting_id AND m.status = 'Active'
  LIMIT 1;
$$;
GRANT EXECUTE ON FUNCTION public.get_public_meeting_info(UUID) TO anon, authenticated;

-- นโยบายตารางลงทะเบียนเข้าประชุมผ่าน QR Code (จำกัดการอ่านข้อมูลการประชุมตามสิทธิ์จังหวัด/ศูนย์ และเปิดให้สแกนลงชื่อได้เฉพาะการเพิ่มรายชื่อ)
DROP POLICY IF EXISTS "meetings_public_qr_read" ON public.mediation_meetings;

DROP POLICY IF EXISTS "attendees_public_select" ON public.mediation_meeting_attendees;
DROP POLICY IF EXISTS "attendees_owner_select" ON public.mediation_meeting_attendees;
CREATE POLICY "attendees_owner_select" ON public.mediation_meeting_attendees FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.mediation_meetings m WHERE m.id = meeting_id AND public.can_access_center(m.user_id))
);

DROP POLICY IF EXISTS "attendees_public_insert" ON public.mediation_meeting_attendees;
CREATE POLICY "attendees_public_insert" ON public.mediation_meeting_attendees FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.mediation_meetings m WHERE m.id = meeting_id AND m.status = 'Active')
);

DROP POLICY IF EXISTS "attendees_owner_delete" ON public.mediation_meeting_attendees;
CREATE POLICY "attendees_owner_delete" ON public.mediation_meeting_attendees FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.mediation_meetings m WHERE m.id = meeting_id AND public.can_access_center(m.user_id))
);

-- นโยบายรายการค่าใช้จ่ายย่อยงบประมาณ
DROP POLICY IF EXISTS "budget_items_all" ON public.pmo_center_budget_items;
CREATE POLICY "budget_items_all" ON public.pmo_center_budget_items FOR ALL USING (
  EXISTS (SELECT 1 FROM public.pmo_center_budgets b WHERE b.id = budget_id AND public.can_access_center(b.user_id))
) WITH CHECK (
  EXISTS (SELECT 1 FROM public.pmo_center_budgets b WHERE b.id = budget_id AND public.can_access_center(b.user_id))
);

-- นโยบายตารางอ้างอิงและตั้งค่าองค์กรต้นแบบ
DROP POLICY IF EXISTS "award_settings_read" ON public.mediation_award_settings;
CREATE POLICY "award_settings_read" ON public.mediation_award_settings FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "award_settings_admin" ON public.mediation_award_settings;
CREATE POLICY "award_settings_admin" ON public.mediation_award_settings FOR ALL USING (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS "center_grades_read" ON public.mediation_center_grades;
CREATE POLICY "center_grades_read" ON public.mediation_center_grades FOR SELECT USING (
  public.get_my_role() = 'admin'
  OR (user_id IS NOT NULL AND public.can_access_center(user_id))
);
DROP POLICY IF EXISTS "center_grades_admin" ON public.mediation_center_grades;
CREATE POLICY "center_grades_admin" ON public.mediation_center_grades FOR ALL USING (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS "case_statuses_read" ON public.dispute_case_statuses;
CREATE POLICY "case_statuses_read" ON public.dispute_case_statuses FOR SELECT USING (true);
DROP POLICY IF EXISTS "case_statuses_admin" ON public.dispute_case_statuses;
CREATE POLICY "case_statuses_admin" ON public.dispute_case_statuses FOR ALL USING (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS "other_law_options_read" ON public.dispute_other_law_options;
CREATE POLICY "other_law_options_read" ON public.dispute_other_law_options FOR SELECT USING (true);
DROP POLICY IF EXISTS "other_law_options_admin" ON public.dispute_other_law_options;
CREATE POLICY "other_law_options_admin" ON public.dispute_other_law_options FOR ALL USING (public.get_my_role() = 'admin');


-- ==============================================================================
-- ฟังก์ชัน RPC สรุปยอด Dashboard และ Tracking ฝั่ง PostgreSQL (SECURITY INVOKER ตาม RLS)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.get_dashboard_summary_rpc(
  p_start_date DATE DEFAULT NULL,
  p_end_date DATE DEFAULT NULL,
  p_year_be TEXT DEFAULT NULL,
  p_zero_month INT DEFAULT NULL,
  p_zero_year INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'meetings', (
      SELECT count(*) FROM public.mediation_meetings
      WHERE status = 'Active'
        AND (p_start_date IS NULL OR (meeting_date >= p_start_date AND meeting_date <= p_end_date))
    ),
    'plans', (
      SELECT count(*) FROM public.pmo_center_plans
      WHERE status = 'Active'
        AND (p_year_be IS NULL OR p_year_be = '' OR year = p_year_be)
    ),
    'activities', (
      SELECT count(*) FROM public.mediation_activities
      WHERE status = 'Active'
        AND (p_start_date IS NULL OR (activity_date >= p_start_date AND activity_date <= p_end_date))
    ),
    'trainings', (
      SELECT count(*) FROM public.mediation_trainings
      WHERE status = 'Active'
        AND (p_start_date IS NULL OR (training_date >= p_start_date AND training_date <= p_end_date))
    ),
    'budgets', (
      SELECT count(*) FROM public.pmo_center_budgets
      WHERE status = 'Active'
        AND (p_start_date IS NULL OR (approval_date >= p_start_date AND approval_date <= p_end_date))
    ),
    'totalBudget', (
      SELECT coalesce(sum(budget_amount), 0) FROM public.pmo_center_budgets
      WHERE status = 'Active'
        AND (p_start_date IS NULL OR (approval_date >= p_start_date AND approval_date <= p_end_date))
    ),
    'emsReports', (
      SELECT count(*) FROM public.dispute_ems_reports
      WHERE status = 'Active'
        AND (p_start_date IS NULL OR (end_date_mediation >= p_start_date AND end_date_mediation <= p_end_date))
    ),
    'totalDisputeValue', (
      SELECT coalesce(sum(value_in_dispute), 0) FROM public.dispute_ems_reports
      WHERE status = 'Active'
        AND (p_start_date IS NULL OR (end_date_mediation >= p_start_date AND end_date_mediation <= p_end_date))
    ),
    'successCount', (
      SELECT count(*) FROM public.dispute_ems_reports
      WHERE status = 'Active'
        AND trim(coalesce(case_final, '')) = 'ตกลงกันได้'
        AND (p_start_date IS NULL OR (end_date_mediation >= p_start_date AND end_date_mediation <= p_end_date))
    ),
    'failCount', (
      SELECT count(*) FROM public.dispute_ems_reports
      WHERE status = 'Active'
        AND trim(coalesce(case_final, '')) = 'ตกลงกันไม่ได้'
        AND (p_start_date IS NULL OR (end_date_mediation >= p_start_date AND end_date_mediation <= p_end_date))
    ),
    'otherLaws', (
      SELECT count(*) FROM public.dispute_other_laws
      WHERE status = 'Active'
        AND (p_start_date IS NULL OR (report_date >= p_start_date AND report_date <= p_end_date))
    ),
    'hasZeroReport', (
      SELECT EXISTS (
        SELECT 1 FROM public.mediation_zero_reports
        WHERE user_id = auth.uid()
          AND month = p_zero_month
          AND year = p_zero_year
          AND status = 'Active'
      )
    )
  );
$$;
GRANT EXECUTE ON FUNCTION public.get_dashboard_summary_rpc(DATE, DATE, TEXT, INT, INT) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_center_tracking_rpc(
  p_month INT,
  p_year_be INT
)
RETURNS TABLE(
  id UUID,
  unit_code TEXT,
  name TEXT,
  province TEXT,
  district TEXT,
  subdistrict TEXT,
  phone TEXT,
  report_count BIGINT,
  zero_reporter_name TEXT,
  zero_reporter_position TEXT,
  zero_reporter_phone TEXT,
  zero_created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH bounds AS (
    SELECT
      make_date(p_year_be - 543, p_month, 1) AS start_dt,
      (make_date(p_year_be - 543, p_month, 1) + INTERVAL '1 month - 1 day')::date AS end_dt
  ),
  monthly_counts AS (
    SELECT user_id, count(*) AS cnt FROM (
      SELECT m.user_id FROM public.mediation_meetings m, bounds b WHERE m.status = 'Active' AND m.meeting_date BETWEEN b.start_dt AND b.end_dt
      UNION ALL
      SELECT a.user_id FROM public.mediation_activities a, bounds b WHERE a.status = 'Active' AND a.activity_date BETWEEN b.start_dt AND b.end_dt
      UNION ALL
      SELECT t.user_id FROM public.mediation_trainings t, bounds b WHERE t.status = 'Active' AND t.training_date BETWEEN b.start_dt AND b.end_dt
      UNION ALL
      SELECT e.user_id FROM public.dispute_ems_reports e, bounds b WHERE e.status = 'Active' AND e.end_date_mediation BETWEEN b.start_dt AND b.end_dt
      UNION ALL
      SELECT l.user_id FROM public.dispute_other_laws l, bounds b WHERE l.status = 'Active' AND l.report_date BETWEEN b.start_dt AND b.end_dt
    ) all_reports
    GROUP BY user_id
  )
  SELECT
    p.id,
    p.unit_code,
    coalesce(p.name, p.unit_code) AS name,
    coalesce(p.province, '-') AS province,
    coalesce(p.district, '-') AS district,
    coalesce(p.subdistrict, '-') AS subdistrict,
    coalesce(p.phone, '-') AS phone,
    coalesce(mc.cnt, 0) AS report_count,
    z.reporter_name AS zero_reporter_name,
    z.reporter_position AS zero_reporter_position,
    z.reporter_phone AS zero_reporter_phone,
    z.created_at AS zero_created_at
  FROM public.app_user_profiles p
  LEFT JOIN monthly_counts mc ON mc.user_id = p.id
  LEFT JOIN LATERAL (
    SELECT zr.reporter_name, zr.reporter_position, zr.reporter_phone, zr.created_at
    FROM public.mediation_zero_reports zr
    WHERE zr.user_id = p.id AND zr.month = p_month AND zr.year = p_year_be AND zr.status = 'Active'
    ORDER BY zr.created_at DESC
    LIMIT 1
  ) z ON true
  WHERE p.role = 'user' AND p.status = 'เปิด' AND coalesce(p.unit_code, '') <> 'ศกช.กท 000000'
  ORDER BY coalesce(p.province, '-') ASC, p.unit_code ASC;
$$;
GRANT EXECUTE ON FUNCTION public.get_center_tracking_rpc(INT, INT) TO authenticated;


-- ==============================================================================
-- 5. กลุ่มทะเบียนศูนย์ไกล่เกลี่ย คณะทำงาน และการตรวจประเมินมาตรฐาน (Master Registry)
-- ==============================================================================
ALTER TABLE public.app_user_profiles
  ADD COLUMN IF NOT EXISTS center_code TEXT,
  ADD COLUMN IF NOT EXISTS legacy_center_key TEXT,
  ADD COLUMN IF NOT EXISTS central_group TEXT,
  ADD COLUMN IF NOT EXISTS can_manage_registry BOOLEAN DEFAULT false;

CREATE OR REPLACE FUNCTION public.can_manage_master_registry()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(can_manage_registry, false) FROM public.app_user_profiles WHERE id = auth.uid();
$$;

CREATE INDEX IF NOT EXISTS idx_app_user_profiles_center_code ON public.app_user_profiles(center_code);

CREATE TABLE IF NOT EXISTS public.mediation_centers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fiscal_year TEXT NOT NULL DEFAULT '2568',
  center_code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'community',
  province TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  subdistrict TEXT DEFAULT '',
  region TEXT NOT NULL DEFAULT 'อื่นๆ',
  coordinator_name TEXT,
  phone TEXT,
  mediators_count INT DEFAULT 0,
  status TEXT DEFAULT 'ขึ้นทะเบียนแล้ว',
  established_date DATE,
  legacy_rowkey TEXT UNIQUE,
  abbreviation TEXT DEFAULT 'ศกช.',
  center_type_current TEXT,
  center_type_original TEXT,
  center_type_new TEXT,
  address_no TEXT,
  moo TEXT,
  village_or_building TEXT,
  road_soi TEXT,
  postcode TEXT,
  area_code TEXT,
  province_abbr TEXT,
  center_seq TEXT,
  co_applicants_count INT DEFAULT 0,
  has_signboard TEXT,
  has_photo TEXT,
  photo_url TEXT,
  latitude NUMERIC(12, 8),
  longitude NUMERIC(12, 8),
  raw_lat_long TEXT,
  order_no TEXT,
  order_year TEXT,
  notes TEXT,
  venue_type TEXT,
  organization_type TEXT,
  application_day TEXT,
  application_month TEXT,
  application_year TEXT,
  has_score BOOLEAN DEFAULT false,
  has_qualification BOOLEAN DEFAULT false,
  order_date_day TEXT,
  order_date_month TEXT,
  order_date_year TEXT,
  is_score_passed BOOLEAN DEFAULT false,
  termination_order_no TEXT,
  termination_order_year TEXT,
  termination_date TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mediation_centers_center_code ON public.mediation_centers(center_code);
CREATE INDEX IF NOT EXISTS idx_mediation_centers_province ON public.mediation_centers(province);
CREATE INDEX IF NOT EXISTS idx_mc_norm_prov ON public.mediation_centers (public.normalize_province_name(province));

CREATE TABLE IF NOT EXISTS public.mediation_center_committees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_committee_key TEXT UNIQUE,
  legacy_center_key TEXT,
  center_id UUID REFERENCES public.mediation_centers(id) ON DELETE SET NULL,
  citizen_id TEXT,
  title TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  ethnicity TEXT DEFAULT 'ไทย',
  nationality TEXT DEFAULT 'ไทย',
  address_no TEXT,
  moo TEXT,
  village_or_building TEXT,
  road_soi TEXT,
  subdistrict TEXT,
  district TEXT,
  province TEXT,
  postcode TEXT,
  phone TEXT,
  fax TEXT,
  email TEXT,
  is_establishment_applicant BOOLEAN DEFAULT false,
  is_trained_mediator BOOLEAN DEFAULT false,
  is_trained_center_committee BOOLEAN DEFAULT false,
  training_batch TEXT,
  certificate_no TEXT,
  social_position TEXT,
  committee_role TEXT NOT NULL DEFAULT 'คณะทำงาน',
  term_status TEXT DEFAULT 'active',
  is_competent BOOLEAN DEFAULT true,
  has_no_imprisonment BOOLEAN DEFAULT true,
  order_no TEXT,
  order_year TEXT,
  order_seq TEXT,
  extension_order_no TEXT,
  extension_order_year TEXT,
  amendment_order_no TEXT,
  amendment_order_year TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mediation_center_committees_center_id ON public.mediation_center_committees(center_id);
CREATE INDEX IF NOT EXISTS idx_mediation_center_committees_legacy_center ON public.mediation_center_committees(legacy_center_key);
CREATE INDEX IF NOT EXISTS idx_mediation_center_committees_province ON public.mediation_center_committees(province);
CREATE INDEX IF NOT EXISTS idx_mcc_norm_prov ON public.mediation_center_committees (public.normalize_province_name(province));

CREATE TABLE IF NOT EXISTS public.mediation_center_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legacy_assessment_key TEXT,
  legacy_center_key TEXT,
  center_code TEXT,
  center_id UUID REFERENCES public.mediation_centers(id) ON DELETE SET NULL,
  assessment_type TEXT NOT NULL,
  center_name TEXT,
  province TEXT,
  district TEXT,
  subdistrict TEXT,
  fiscal_year TEXT,
  assessment_result TEXT,
  grade_tier TEXT,
  raw_data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(assessment_type, legacy_assessment_key)
);
CREATE INDEX IF NOT EXISTS idx_mediation_center_assessments_center_id ON public.mediation_center_assessments(center_id);
CREATE INDEX IF NOT EXISTS idx_mediation_center_assessments_province ON public.mediation_center_assessments(province);
CREATE INDEX IF NOT EXISTS idx_mediation_center_assessments_type ON public.mediation_center_assessments(assessment_type);
CREATE INDEX IF NOT EXISTS idx_mca_norm_prov ON public.mediation_center_assessments (public.normalize_province_name(province));

ALTER TABLE public.mediation_centers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_center_committees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mediation_center_assessments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "master_centers_staff_all" ON public.mediation_centers;
CREATE POLICY "master_centers_staff_all" ON public.mediation_centers FOR ALL
  USING ((SELECT public.can_manage_master_registry()) = true)
  WITH CHECK ((SELECT public.can_manage_master_registry()) = true);

DROP POLICY IF EXISTS "master_centers_user_self" ON public.mediation_centers;
CREATE POLICY "master_centers_user_self" ON public.mediation_centers FOR SELECT USING (
  (SELECT public.get_my_role()) = 'user' AND EXISTS (
    SELECT 1 FROM public.app_user_profiles p
    WHERE p.id = (SELECT auth.uid()) AND (p.center_code = mediation_centers.center_code OR p.legacy_center_key = mediation_centers.legacy_rowkey)
  )
);

DROP POLICY IF EXISTS "committees_staff_pdpa" ON public.mediation_center_committees;
CREATE POLICY "committees_staff_pdpa" ON public.mediation_center_committees FOR ALL
  USING ((SELECT public.can_manage_master_registry()) = true)
  WITH CHECK ((SELECT public.can_manage_master_registry()) = true);

DROP POLICY IF EXISTS "assessments_staff_all" ON public.mediation_center_assessments;
CREATE POLICY "assessments_staff_all" ON public.mediation_center_assessments FOR ALL
  USING ((SELECT public.can_manage_master_registry()) = true)
  WITH CHECK ((SELECT public.can_manage_master_registry()) = true);


CREATE OR REPLACE FUNCTION public.get_staff_centers_summary_rpc()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'totalCenters', (SELECT count(*) FROM public.mediation_centers WHERE coalesce(center_code, '') <> 'ศกช.กท 000000'),
    'activeCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(center_code, '') <> 'ศกช.กท 000000'
        AND (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง', 'ยุติ')
    ),
    'terminatedCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(center_code, '') <> 'ศกช.กท 000000'
        AND ((coalesce(trim(termination_order_no), '') <> '' AND trim(termination_order_no) NOT LIKE '-%')
          OR coalesce(status, '') = 'ยุติ')
    ),
    'totalCommittees', (
      SELECT count(*) FROM public.mediation_center_committees
      WHERE coalesce(legacy_center_key, '') <> 'DEMO_CENTER_000000'
        AND coalesce(term_status, 'active') <> 'deleted'
    ),
    'trainedCommittees', (
      SELECT count(*) FROM public.mediation_center_committees
      WHERE coalesce(legacy_center_key, '') <> 'DEMO_CENTER_000000'
        AND coalesce(term_status, 'active') <> 'deleted'
        AND (is_trained_mediator = true OR is_trained_center_committee = true)
    ),
    'establishmentAssessments', (
      SELECT count(*) FROM public.mediation_center_assessments
      WHERE assessment_type = 'establishment' AND coalesce(center_code, '') <> 'ศกช.กท 000000'
    ),
    'annualAssessments', (
      SELECT count(*) FROM public.mediation_center_assessments
      WHERE assessment_type = 'annual' AND coalesce(center_code, '') <> 'ศกช.กท 000000'
    )
  );
$$;
GRANT EXECUTE ON FUNCTION public.get_staff_centers_summary_rpc() TO authenticated;

-- คงสิทธิ์อ่านของ All_KSR บนตารางทะเบียนศูนย์ที่ใช้ร่วมกันในเว็บอบรม
DROP POLICY IF EXISTS "all_ksr_training_read_centers" ON public.mediation_centers;
CREATE POLICY "all_ksr_training_read_centers" ON public.mediation_centers FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "all_ksr_training_read_assessments" ON public.mediation_center_assessments;
CREATE POLICY "all_ksr_training_read_assessments" ON public.mediation_center_assessments FOR SELECT USING (auth.uid() IS NOT NULL);

-- ตั้งค่าเริ่มต้นประเมินศูนย์ต้นแบบ
INSERT INTO public.mediation_award_settings (id, target_year)
VALUES (1, '2569')
ON CONFLICT (id) DO NOTHING;

-- สร้างโปรไฟล์ UMD ให้อัตโนมัติสำหรับผู้ใช้ที่มีอยู่ในโปรเจกต์อบรม (เช่น admin จาก all-ksr-training)
UPDATE public.app_user_profiles SET can_manage_registry = true WHERE role = 'admin' AND central_group IS NULL;

INSERT INTO public.app_user_profiles (id, unit_code, email, role, status, name, province, can_manage_registry)
SELECT
  u.id,
  CASE
    WHEN lower(u.email) = 'admin@rlpd.go.th' THEN 'ADMIN'
    WHEN u.email ILIKE '%admin%' OR u.email ILIKE '%rlpd888%' THEN 'ADM-' || upper(substr(replace(u.id::text, '-', ''), 1, 6))
    ELSE 'TRN-' || upper(substr(replace(u.id::text, '-', ''), 1, 6))
  END,
  u.email,
  CASE
    WHEN u.email ILIKE '%admin%' OR u.email ILIKE '%rlpd888%' THEN 'admin'
    ELSE 'subadmin'
  END,
  'เปิด',
  coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
  'กรุงเทพมหานคร',
  (u.email ILIKE '%admin%' OR u.email ILIKE '%rlpd888%')
FROM auth.users u
WHERE u.email IS NOT NULL
ON CONFLICT DO NOTHING;

NOTIFY pgrst, 'reload schema';
