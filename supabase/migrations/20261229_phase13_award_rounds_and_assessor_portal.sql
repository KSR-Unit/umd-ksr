-- ==============================================================================
-- Migration: Phase 13 - Multi-Year Award Rounds, Postal Submission Support,
--            and Standalone Subcommittee Assessor Portal (/assessor)
-- ==============================================================================

-- 1. ตารางรอบประกวดองค์กรต้นแบบรายปี (1 แถวต่อ 1 ปี พ.ศ. ล็อกเกณฑ์ย้อนหลังไม่ให้กระทบกัน)
CREATE TABLE IF NOT EXISTS public.mediation_award_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'reviewing', 'closed')),
  start_date DATE,
  end_date DATE,
  welcome_message TEXT,
  regulation_link TEXT,
  eligibility_config JSONB NOT NULL DEFAULT '{
    "required_eval_year": "2569",
    "min_grade": "A",
    "min_score": 81,
    "min_registered_years": 1,
    "registered_before_date": null,
    "require_active_center": true,
    "stage1_pass_score": 65
  }'::jsonb,
  stage1_criteria_config JSONB,
  stage2_criteria_config JSONB,
  consent_config JSONB,
  award_tiers_config JSONB NOT NULL DEFAULT '[
    {"key": "excellent", "label": "รางวัลดีเด่น", "minScore": 85},
    {"key": "good", "label": "รางวัลดี", "minScore": 75},
    {"key": "honorable", "label": "รางวัลชมเชย", "minScore": 65}
  ]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.mediation_award_rounds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "award_rounds_read" ON public.mediation_award_rounds;
CREATE POLICY "award_rounds_read"
  ON public.mediation_award_rounds
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "award_rounds_admin" ON public.mediation_award_rounds;
CREATE POLICY "award_rounds_admin"
  ON public.mediation_award_rounds
  FOR ALL
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- ซิงก์รอบปัจจุบันจาก mediation_award_settings (id = 1) เข้าสู่ mediation_award_rounds อัตโนมัติ
INSERT INTO public.mediation_award_rounds (
  year, status, start_date, end_date, welcome_message, regulation_link,
  eligibility_config, stage1_criteria_config, consent_config, is_active
)
SELECT
  coalesce(nullif(trim(target_year), ''), '2570'),
  'open',
  start_date,
  end_date,
  welcome_message,
  regulation_link,
  coalesce(eligibility_config, '{"required_eval_year":"2569","min_grade":"A","min_score":81,"min_registered_years":1,"registered_before_date":null,"require_active_center":true,"stage1_pass_score":65}'::jsonb),
  criteria_config,
  consent_config,
  true
FROM public.mediation_award_settings
WHERE id = 1
ON CONFLICT (year) DO UPDATE SET
  start_date = coalesce(public.mediation_award_rounds.start_date, EXCLUDED.start_date),
  end_date = coalesce(public.mediation_award_rounds.end_date, EXCLUDED.end_date),
  eligibility_config = coalesce(public.mediation_award_rounds.eligibility_config, EXCLUDED.eligibility_config),
  updated_at = now();

-- ตรวจสอบว่าต้องมีอย่างน้อย 1 รอบที่ is_active = true
UPDATE public.mediation_award_rounds
SET is_active = true
WHERE year = (SELECT coalesce(nullif(trim(target_year), ''), '2570') FROM public.mediation_award_settings WHERE id = 1)
  AND NOT EXISTS (SELECT 1 FROM public.mediation_award_rounds WHERE is_active = true);

-- 2. อัปเกรดตารางใบสมัคร mediation_self_assessments รองรับช่องทางไปรษณีย์/ยื่นด้วยตนเอง และผลคะแนนคณะอนุกรรมการ
ALTER TABLE public.mediation_self_assessments
  ADD COLUMN IF NOT EXISTS round_id UUID REFERENCES public.mediation_award_rounds(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS submission_channel TEXT NOT NULL DEFAULT 'online',
  ADD COLUMN IF NOT EXISTS postal_tracking_no TEXT,
  ADD COLUMN IF NOT EXISTS postal_received_date DATE,
  ADD COLUMN IF NOT EXISTS postal_attachment_url TEXT,
  ADD COLUMN IF NOT EXISTS stage1_avg_score NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS stage1_passed BOOLEAN,
  ADD COLUMN IF NOT EXISTS stage2_avg_score NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS final_award_tier TEXT,
  ADD COLUMN IF NOT EXISTS public_disclosure_approved BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS complaint_note TEXT;

-- ผูก round_id ให้ใบสมัครเดิมที่ปีตรงกัน
UPDATE public.mediation_self_assessments sa
SET round_id = r.id
FROM public.mediation_award_rounds r
WHERE sa.round_id IS NULL
  AND trim(coalesce(sa.year, '')) = trim(r.year);

-- 3. ทะเบียนคณะอนุกรรมการตรวจประเมินแต่ละรอบปี (เข้าผ่านลิงก์เชิญ + PIN 6 หลัก)
CREATE TABLE IF NOT EXISTS public.mediation_award_assessors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_year TEXT NOT NULL,
  full_name TEXT NOT NULL,
  organization TEXT,
  phone TEXT,
  email TEXT,
  invite_token TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  last_login_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mediation_award_assessors_round
  ON public.mediation_award_assessors(round_year, status);

ALTER TABLE public.mediation_award_assessors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "award_assessors_admin_only" ON public.mediation_award_assessors;
CREATE POLICY "award_assessors_admin_only"
  ON public.mediation_award_assessors
  FOR ALL
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- 4. การมอบหมายศูนย์ให้คณะอนุกรรมการแต่ละท่าน (แยกขั้นที่ 1 เอกสาร และขั้นที่ 2 Site Visit Review)
CREATE TABLE IF NOT EXISTS public.mediation_award_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_year TEXT NOT NULL,
  assessment_id UUID NOT NULL REFERENCES public.mediation_self_assessments(id) ON DELETE CASCADE,
  assessor_id UUID NOT NULL REFERENCES public.mediation_award_assessors(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('stage1_doc', 'stage2_site_visit')),
  visit_mode TEXT CHECK (visit_mode IS NULL OR visit_mode IN ('online', 'onsite')),
  visit_date DATE,
  status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'in_progress', 'submitted')),
  assigned_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (assessment_id, assessor_id, stage)
);

CREATE INDEX IF NOT EXISTS idx_mediation_award_assignments_assessor
  ON public.mediation_award_assignments(assessor_id, round_year, stage);
CREATE INDEX IF NOT EXISTS idx_mediation_award_assignments_assessment
  ON public.mediation_award_assignments(assessment_id, stage);

ALTER TABLE public.mediation_award_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "award_assignments_admin_only" ON public.mediation_award_assignments;
CREATE POLICY "award_assignments_admin_only"
  ON public.mediation_award_assignments
  FOR ALL
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');

-- 5. ผลการตรวจประเมินรายข้อของคณะอนุกรรมการแต่ละท่าน (เก็บแยกคนละแถว ป้องกันเห็นคะแนนกันก่อนปิดรอบ)
CREATE TABLE IF NOT EXISTS public.mediation_award_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL UNIQUE REFERENCES public.mediation_award_assignments(id) ON DELETE CASCADE,
  round_year TEXT NOT NULL,
  assessment_id UUID NOT NULL REFERENCES public.mediation_self_assessments(id) ON DELETE CASCADE,
  assessor_id UUID NOT NULL REFERENCES public.mediation_award_assessors(id) ON DELETE CASCADE,
  stage TEXT NOT NULL CHECK (stage IN ('stage1_doc', 'stage2_site_visit')),
  conflict_declared BOOLEAN NOT NULL DEFAULT false,
  criteria_scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_score NUMERIC(6,2) NOT NULL DEFAULT 0,
  strengths TEXT,
  recommendations TEXT,
  evidence_url TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted')),
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mediation_award_reviews_assessment
  ON public.mediation_award_reviews(assessment_id, stage, status);

ALTER TABLE public.mediation_award_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "award_reviews_admin_only" ON public.mediation_award_reviews;
CREATE POLICY "award_reviews_admin_only"
  ON public.mediation_award_reviews
  FOR ALL
  USING (public.get_my_role() = 'admin')
  WITH CHECK (public.get_my_role() = 'admin');
