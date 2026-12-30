-- =============================================================================
-- Phase 14: ระบบกลั่นกรองเบื้องต้นโดยเจ้าหน้าที่ และห้องประชุมลงมติคณะอนุกรรมการ ขั้นที่ 1 (อกตบ.)
-- แยกคะแนน 3 ชั้นชัดเจน: ศูนย์ประเมินตนเอง -> เจ้าหน้าที่กลั่นกรอง -> มติคณะอนุกรรมการขั้นที่ 1
-- =============================================================================

ALTER TABLE public.mediation_self_assessments
  ADD COLUMN IF NOT EXISTS staff_screening JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS staff_screened_score NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS staff_screening_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS staff_screening_summary TEXT,
  ADD COLUMN IF NOT EXISTS staff_screened_by UUID REFERENCES public.app_user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS staff_screened_by_name TEXT,
  ADD COLUMN IF NOT EXISTS staff_screened_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS stage1_resolution JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS stage1_resolution_status TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS stage1_meeting_no TEXT,
  ADD COLUMN IF NOT EXISTS stage1_meeting_date DATE,
  ADD COLUMN IF NOT EXISTS stage1_meeting_note TEXT,
  ADD COLUMN IF NOT EXISTS stage1_resolved_by UUID REFERENCES public.app_user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS stage1_resolved_by_name TEXT,
  ADD COLUMN IF NOT EXISTS stage1_resolved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS stage1_resolution_history JSONB NOT NULL DEFAULT '[]'::jsonb;
