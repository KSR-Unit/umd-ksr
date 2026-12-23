-- ==============================================================================
-- Migration: Phase 3 Super Admin Settings, PDPA Consent, Past Assessment Lock & Prep
-- ==============================================================================

-- 1. เพิ่มคอลัมน์ตั้งค่าระบบขั้นสูงสำหรับผู้ดูแลระบบสูงสุดใน mediation_registry_settings
ALTER TABLE public.mediation_registry_settings
  ADD COLUMN IF NOT EXISTS verify_link_ttl_minutes INT NOT NULL DEFAULT 1440,
  ADD COLUMN IF NOT EXISTS lock_past_assessments BOOLEAN NOT NULL DEFAULT true;

-- 2. เพิ่มคอลัมน์บันทึกการรับทราบ PDPA และวันเริ่ม/วันครบวาระคณะทำงาน (เตรียมโมดูลต่อวาระ/แก้ไขคำสั่ง)
ALTER TABLE public.mediation_center_committees
  ADD COLUMN IF NOT EXISTS pdpa_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS term_start_date DATE,
  ADD COLUMN IF NOT EXISTS term_end_date DATE;

CREATE INDEX IF NOT EXISTS idx_committees_term_end_date
  ON public.mediation_center_committees (term_end_date)
  WHERE term_end_date IS NOT NULL;

-- 3. ฟังก์ชันตรวจสอบสิทธิ์ผู้ดูแลระบบสูงสุด (Super Admin)
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.app_user_profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.status = 'เปิด'
      AND (
        coalesce(trim(p.central_group), '') = ''
        OR upper(coalesce(p.unit_code, '')) = 'ADMIN'
        OR lower(coalesce(p.email, '')) IN ('rlpd888rlpd@gmail.com', 'admin@rlpd.go.th')
        OR coalesce(p.name, '') ILIKE '%Super Admin%'
        OR coalesce(p.name, '') ILIKE '%ผู้ดูแลระบบสูงสุด%'
      )
  );
$$;

-- 4. ฟังก์ชันแปลงวันที่ลงนามคำสั่ง (วัน/เดือน/ปี พ.ศ.) เป็นคอลัมน์ DATE มาตรฐาน (established_date)
CREATE OR REPLACE FUNCTION public.parse_thai_order_date(p_day TEXT, p_month TEXT, p_year TEXT)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_d INT;
  v_m INT;
  v_y INT;
  v_m_txt TEXT := trim(coalesce(p_month, ''));
BEGIN
  IF trim(coalesce(p_day, '')) !~ '^\d{1,2}$' OR trim(coalesce(p_year, '')) !~ '^\d{4}$' THEN
    RETURN NULL;
  END IF;
  v_d := trim(p_day)::INT;
  v_y := trim(p_year)::INT;
  IF v_y > 2400 THEN v_y := v_y - 543; END IF;

  IF v_m_txt ~ '^\d{1,2}$' THEN
    v_m := v_m_txt::INT;
  ELSE
    v_m := CASE v_m_txt
      WHEN 'มกราคม' THEN 1 WHEN 'ม.ค.' THEN 1
      WHEN 'กุมภาพันธ์' THEN 2 WHEN 'ก.พ.' THEN 2
      WHEN 'มีนาคม' THEN 3 WHEN 'มี.ค.' THEN 3
      WHEN 'เมษายน' THEN 4 WHEN 'เม.ย.' THEN 4
      WHEN 'พฤษภาคม' THEN 5 WHEN 'พ.ค.' THEN 5
      WHEN 'มิถุนายน' THEN 6 WHEN 'มิ.ย.' THEN 6
      WHEN 'กรกฎาคม' THEN 7 WHEN 'ก.ค.' THEN 7
      WHEN 'สิงหาคม' THEN 8 WHEN 'ส.ค.' THEN 8
      WHEN 'กันยายน' THEN 9 WHEN 'ก.ย.' THEN 9
      WHEN 'ตุลาคม' THEN 10 WHEN 'ต.ค.' THEN 10
      WHEN 'พฤศจิกายน' THEN 11 WHEN 'พ.ย.' THEN 11
      WHEN 'ธันวาคม' THEN 12 WHEN 'ธ.ค.' THEN 12
      ELSE NULL
    END;
  END IF;

  IF v_d IS NULL OR v_m IS NULL OR v_y IS NULL OR v_m < 1 OR v_m > 12 OR v_d < 1 OR v_d > 31 OR v_y < 1900 OR v_y > 2500 THEN
    RETURN NULL;
  END IF;

  RETURN make_date(v_y, v_m, v_d);
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_sync_center_established_date()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_parsed DATE;
BEGIN
  v_parsed := public.parse_thai_order_date(NEW.order_date_day, NEW.order_date_month, NEW.order_date_year);
  IF v_parsed IS NOT NULL THEN
    NEW.established_date := v_parsed;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_established_date ON public.mediation_centers;
CREATE TRIGGER trg_sync_established_date
  BEFORE INSERT OR UPDATE OF order_date_day, order_date_month, order_date_year
  ON public.mediation_centers
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_sync_center_established_date();

-- เติมคอลัมน์ established_date ให้ศูนย์เดิมที่มีวันที่ลงนามคำสั่งครบ (ไม่กระทบคอลัมน์เก่า)
UPDATE public.mediation_centers
SET established_date = public.parse_thai_order_date(order_date_day, order_date_month, order_date_year)
WHERE established_date IS NULL
  AND coalesce(trim(order_date_day), '') <> ''
  AND coalesce(trim(order_date_month), '') <> ''
  AND coalesce(trim(order_date_year), '') <> ''
  AND public.parse_thai_order_date(order_date_day, order_date_month, order_date_year) IS NOT NULL;

-- 5. Trigger ป้องกันเจ้าหน้าที่ทั่วไปแก้ไขหรือลบผลประเมินย้อนหลัง (เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น)
CREATE OR REPLACE FUNCTION public.trg_guard_past_assessments()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lock BOOLEAN := true;
  v_now_bkk TIMESTAMP := NOW() AT TIME ZONE 'Asia/Bangkok';
  v_curr_fy INT;
  v_row_fy INT;
  v_is_registered BOOLEAN := false;
BEGIN
  -- อนุญาต Service Role และผู้ดูแลระบบสูงสุดเสมอ
  IF auth.uid() IS NULL OR public.is_super_admin() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT coalesce(lock_past_assessments, true)
  INTO v_lock
  FROM public.mediation_registry_settings
  WHERE id = 1
  LIMIT 1;

  IF NOT coalesce(v_lock, true) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_curr_fy := EXTRACT(YEAR FROM v_now_bkk)::INT + 543 + CASE WHEN EXTRACT(MONTH FROM v_now_bkk)::INT >= 10 THEN 1 ELSE 0 END;

  IF OLD.assessment_type = 'establishment' THEN
    IF OLD.center_id IS NOT NULL THEN
      SELECT (coalesce(status, '') = 'ขึ้นทะเบียนแล้ว' OR (coalesce(trim(order_no), '') <> '' AND coalesce(trim(order_no), '') <> '0'))
      INTO v_is_registered
      FROM public.mediation_centers
      WHERE id = OLD.center_id
      LIMIT 1;
    END IF;
    IF coalesce(v_is_registered, false) THEN
      RAISE EXCEPTION 'ไม่อนุญาตให้แก้ไขหรือลบผลตรวจตั้งของศูนย์ที่ขึ้นทะเบียนแล้ว (เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น)';
    END IF;
  ELSE
    IF trim(coalesce(OLD.fiscal_year, '')) ~ '^\d{4}$' THEN
      v_row_fy := trim(OLD.fiscal_year)::INT;
      IF v_row_fy < v_curr_fy THEN
        RAISE EXCEPTION 'ไม่อนุญาตให้แก้ไขหรือลบผลประเมินย้อนหลังของปีงบประมาณ พ.ศ. % (เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น)', OLD.fiscal_year;
      END IF;
    ELSE
      RAISE EXCEPTION 'ไม่อนุญาตให้แก้ไขหรือลบผลประเมินนำเข้าย้อนหลัง (เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น)';
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_past_assessments ON public.mediation_center_assessments;
CREATE TRIGGER trg_guard_past_assessments
  BEFORE UPDATE OR DELETE ON public.mediation_center_assessments
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_guard_past_assessments();
