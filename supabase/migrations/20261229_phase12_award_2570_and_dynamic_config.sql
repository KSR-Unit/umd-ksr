-- ==============================================================================
-- Migration: Phase 12 - Backfill Establishment Assessment Fiscal Year,
--            Configurable Award Eligibility & Stage-1 Criteria (Year 2570),
--            and Center-Scoped Self-Assessment Declarations (PDF 2.1 - 2.6)
-- ==============================================================================

-- 1. แก้ปัญหาผลประเมิน "ตรวจตั้ง" แสดง "ปีงบประมาณ พ.ศ. -" (76 รายการนำเข้าจากชีตเดิมที่เว้นว่าง)
--    ดึงปี พ.ศ. จริงจากปีที่ลงนาม/ปีประกาศขึ้นทะเบียนของศูนย์นั้น (เช่น ศกช.อด 010103 -> 2569)
UPDATE public.mediation_center_assessments a
SET
  fiscal_year = coalesce(
    nullif(trim(c.order_date_year), ''),
    nullif(trim(c.order_year), ''),
    CASE WHEN c.established_date IS NOT NULL THEN (extract(year FROM c.established_date)::int + 543)::text ELSE NULL END
  ),
  updated_at = now()
FROM public.mediation_centers c
WHERE a.center_id = c.id
  AND a.assessment_type = 'establishment'
  AND (a.fiscal_year IS NULL OR trim(a.fiscal_year) = '')
  AND (
    nullif(trim(c.order_date_year), '') IS NOT NULL
    OR nullif(trim(c.order_year), '') IS NOT NULL
    OR c.established_date IS NOT NULL
  );

-- 2. อัปเกรดตาราง mediation_award_settings ให้รองรับการตั้งคุณสมบัติและตัวชี้วัดเองระยะยาวโดยไม่ต้องแก้โค้ด
ALTER TABLE public.mediation_award_settings
  ADD COLUMN IF NOT EXISTS eligibility_config JSONB,
  ADD COLUMN IF NOT EXISTS criteria_config JSONB,
  ADD COLUMN IF NOT EXISTS consent_config JSONB;

-- ตั้งค่าเริ่มต้นเกณฑ์ปี 2570 ตามเอกสารประกาศทางการ (ปรับแก้ได้เองจากหน้าจัดการผู้ดูแลระบบ)
UPDATE public.mediation_award_settings
SET
  eligibility_config = coalesce(
    eligibility_config,
    '{
      "required_eval_year": "2569",
      "min_grade": "A",
      "min_score": 81,
      "min_registered_years": 1,
      "require_active_center": true,
      "stage1_pass_score": 65
    }'::jsonb
  ),
  consent_config = coalesce(
    consent_config,
    '[
      {"id": "president_certified", "clause": "2.1", "required": true, "label": "ประธานคณะทำงานบริหารประจำศูนย์ฯ ขอรับรองว่าข้อมูลและเอกสารหลักฐานที่แนบมาทั้งหมดเป็นความจริงและถูกต้องครบถ้วนทุกประการ"},
      {"id": "public_disclosure", "clause": "2.2", "required": true, "label": "ยินยอมให้เปิดเผยรายชื่อศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนต่อสาธารณะบนเว็บไซต์ เพื่อรับฟังความคิดเห็นและตรวจสอบข้อร้องเรียน (เมื่อผ่านเกณฑ์ขั้นที่ 1 ตั้งแต่ 65 คะแนนขึ้นไป)"},
      {"id": "site_visit_consent", "clause": "2.4", "required": true, "label": "ยินยอมและพร้อมรับการตรวจผลงานเชิงประจักษ์จากคณะอนุกรรมการตรวจประเมินฯ ทั้งรูปแบบผ่านสื่ออิเล็กทรอนิกส์ (Online) และ ณ สถานที่ตั้งของศูนย์ (Onsite)"},
      {"id": "learning_center_ready", "clause": "2.6", "required": true, "label": "รับทราบว่าหากได้รับคัดเลือกเป็นองค์กรต้นแบบฯ ระดับดีเด่น พร้อมเป็นศูนย์การเรียนรู้เพื่อถ่ายทอดองค์ความรู้และต่อยอดแก่ศูนย์ไกล่เกลี่ยฯ อื่นต่อไป"}
    ]'::jsonb
  ),
  updated_at = now()
WHERE id = 1;

-- 3. อัปเกรดตาราง mediation_self_assessments รองรับ 1 ใบสมัครต่อ 1 ศูนย์ต่อปี และข้อมูลคำรับรองตามข้อ 2.1-2.6
ALTER TABLE public.mediation_self_assessments
  ADD COLUMN IF NOT EXISTS center_id UUID REFERENCES public.mediation_centers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS consents JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS previously_awarded BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS previous_award_year TEXT,
  ADD COLUMN IF NOT EXISTS continuation_note TEXT,
  ADD COLUMN IF NOT EXISTS certified_by_name TEXT,
  ADD COLUMN IF NOT EXISTS certified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS submitted_by UUID;

-- จัดรูปแบบ unit_code และเชื่อม center_id ของใบสมัครเดิมให้เรียบร้อย
UPDATE public.mediation_self_assessments sa
SET unit_code = trim(sa.unit_code)
WHERE sa.unit_code IS DISTINCT FROM trim(sa.unit_code);

UPDATE public.mediation_self_assessments sa
SET center_id = c.id
FROM public.mediation_centers c
WHERE sa.center_id IS NULL
  AND replace(lower(trim(coalesce(sa.unit_code, ''))), ' ', '') = replace(lower(trim(coalesce(c.center_code, ''))), ' ', '');

-- ลบแถวซ้ำซ้อนที่อาจมีในฐานข้อมูลทดสอบก่อนสร้าง Unique Key (เก็บแถวล่าสุดไว้เสมอ)
DELETE FROM public.mediation_self_assessments a
USING public.mediation_self_assessments b
WHERE a.unit_code = b.unit_code
  AND a.year = b.year
  AND (a.updated_at < b.updated_at OR (a.updated_at = b.updated_at AND a.id::text < b.id::text));

-- เปลี่ยน Unique Key จาก (user_id, year) เป็น (unit_code, year) เพื่อรองรับหลายบัญชี CM-% ในศูนย์เดียวกันโดยไม่เกิดใบสมัครซ้ำ
ALTER TABLE public.mediation_self_assessments
  DROP CONSTRAINT IF EXISTS mediation_self_assessments_user_id_year_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.mediation_self_assessments'::regclass
      AND conname = 'mediation_self_assessments_unit_code_year_key'
  ) THEN
    ALTER TABLE public.mediation_self_assessments
      ADD CONSTRAINT mediation_self_assessments_unit_code_year_key UNIQUE (unit_code, year);
  END IF;
END $$;

-- ปรับปรุง can_read_center_grade ให้ตรวจ status = 'เปิด' เช่นเดียวกับ can_access_center
CREATE OR REPLACE FUNCTION public.can_read_center_grade(p_user_id uuid, p_unit_code text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_status TEXT;
  v_unit TEXT;
  v_center TEXT;
  v_norm_prov TEXT;
  v_target TEXT := replace(lower(trim(coalesce(p_unit_code, ''))), ' ', '');
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  SELECT p.role,
         coalesce(p.status, 'เปิด'),
         replace(lower(trim(coalesce(p.unit_code, ''))), ' ', ''),
         replace(lower(trim(coalesce(p.center_code, ''))), ' ', ''),
         public.normalize_province_name(p.province)
  INTO v_role, v_status, v_unit, v_center, v_norm_prov
  FROM public.app_user_profiles p
  WHERE p.id = v_uid
  LIMIT 1;

  IF v_status <> 'เปิด' THEN
    RETURN false;
  END IF;

  IF v_role = 'admin' THEN
    RETURN true;
  END IF;

  IF v_role = 'user' THEN
    IF p_user_id IS NOT NULL AND p_user_id = v_uid THEN
      RETURN true;
    END IF;
    IF v_target <> '' AND (v_target = v_unit OR (v_center <> '' AND v_target = v_center)) THEN
      RETURN true;
    END IF;
    IF p_user_id IS NOT NULL THEN
      RETURN public.can_access_center(p_user_id);
    END IF;
    RETURN false;
  END IF;

  IF v_role = 'subadmin' THEN
    IF p_user_id IS NOT NULL AND public.can_access_center(p_user_id) THEN
      RETURN true;
    END IF;
    IF v_target <> '' THEN
      RETURN EXISTS (
        SELECT 1
        FROM public.mediation_centers mc
        WHERE replace(lower(trim(coalesce(mc.center_code, ''))), ' ', '') = v_target
          AND public.normalize_province_name(mc.province) = v_norm_prov
      ) OR EXISTS (
        SELECT 1
        FROM public.app_user_profiles up
        WHERE replace(lower(trim(coalesce(up.unit_code, ''))), ' ', '') = v_target
          AND public.normalize_province_name(up.province) = v_norm_prov
      );
    END IF;
  END IF;

  RETURN false;
END;
$$;

-- ปรับนโยบาย RLS ของ mediation_self_assessments ให้สมาชิกในศูนย์เดียวกันอ่านและจัดการใบสมัครของศูนย์ผ่าน unit_code/center_code ได้ต่อเนื่อง
DROP POLICY IF EXISTS "mediation_self_assessments_all" ON public.mediation_self_assessments;
CREATE POLICY "mediation_self_assessments_all"
  ON public.mediation_self_assessments
  FOR ALL
  USING (public.can_access_center(user_id) OR public.can_read_center_grade(user_id, unit_code))
  WITH CHECK (public.can_access_center(user_id) OR public.can_read_center_grade(user_id, unit_code));
