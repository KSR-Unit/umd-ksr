-- Phase 6: เตรียมความพร้อมก่อนตัดขาด Google Sheets (Cutover Preparation)
-- 1) เพิ่มคอลัมน์บันทึกการรับทราบประกาศ PDPA บนตาราง app_user_profiles (รองรับบัญชีศูนย์เดิม U-xxxx และบัญชีใหม่ทุกประเภท)
-- 2) Backfill วันเริ่มวาระ (term_start_date) และวันครบวาระ (term_end_date) ย้อนหลังให้คณะทำงานเดิม
--    ที่ยังไม่มีวันครบวาระ เพื่อให้ตัวกรอง "ใกล้หมดวาระใน 90 วัน" ทำงานได้จริงทั้งประเทศ
-- 3) เพิ่ม Index บน term_end_date สำหรับการค้นหาคณะทำงานที่ใกล้หมดวาระ

ALTER TABLE public.app_user_profiles
  ADD COLUMN IF NOT EXISTS pdpa_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pdpa_accepted_version TEXT;

-- ซิงก์ค่า pdpa_accepted_at จากคณะทำงานที่ยืนยันตัวตนผ่านลิงก์แล้ว (ถ้ามี)
UPDATE public.app_user_profiles up
SET
  pdpa_accepted_at = COALESCE(up.pdpa_accepted_at, cc.pdpa_accepted_at),
  pdpa_accepted_version = COALESCE(up.pdpa_accepted_version, '2569-v1')
FROM public.mediation_center_committees cc
WHERE cc.auth_user_id = up.id
  AND cc.pdpa_accepted_at IS NOT NULL
  AND up.pdpa_accepted_at IS NULL;

-- ฟังก์ชันช่วยคำนวณวันที่ปลอดภัย (รองรับกรณีวันเดิมเป็น 29 ก.พ. เมื่อย้ายไปปีที่ไม่ใช่อธิกสุรทิน)
CREATE OR REPLACE FUNCTION public.safe_make_date(p_year INT, p_month INT, p_day INT)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_max_day INT;
BEGIN
  IF p_year IS NULL OR p_year < 1900 OR p_year > 2100 THEN
    RETURN NULL;
  END IF;
  IF p_month IS NULL OR p_month < 1 OR p_month > 12 THEN
    RETURN NULL;
  END IF;
  v_max_day := EXTRACT(DAY FROM (make_date(p_year, p_month, 1) + INTERVAL '1 month - 1 day'))::INT;
  RETURN make_date(p_year, p_month, GREATEST(1, LEAST(COALESCE(p_day, 1), v_max_day)));
END;
$$;

-- Backfill กรณีที่ 1: คณะทำงานที่มีคำสั่งต่อวาระ (extension_order_year เป็นเลข พ.ศ. 4 หลัก)
-- ใช้วันและเดือนอ้างอิงจากวันที่จัดตั้งศูนย์ (established_date) ในปี พ.ศ. ที่ต่อวาระ + วาระ 3 ปี
UPDATE public.mediation_center_committees cc
SET
  term_start_date = COALESCE(
    cc.term_start_date,
    public.safe_make_date(
      cc.extension_order_year::INT - 543,
      COALESCE(EXTRACT(MONTH FROM mc.established_date)::INT, 1),
      COALESCE(EXTRACT(DAY FROM mc.established_date)::INT, 1)
    )
  ),
  term_end_date = (
    COALESCE(
      cc.term_start_date,
      public.safe_make_date(
        cc.extension_order_year::INT - 543,
        COALESCE(EXTRACT(MONTH FROM mc.established_date)::INT, 1),
        COALESCE(EXTRACT(DAY FROM mc.established_date)::INT, 1)
      )
    ) + INTERVAL '3 years' - INTERVAL '1 day'
  )::DATE
FROM public.mediation_centers mc
WHERE cc.center_id = mc.id
  AND cc.term_end_date IS NULL
  AND cc.extension_order_year ~ '^[0-9]{4}$'
  AND cc.extension_order_year::INT BETWEEN 2560 AND 2600
  AND COALESCE(mc.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง');

-- Backfill กรณีที่ 2: คณะทำงานที่ยังไม่เคยต่อวาระ แต่ศูนย์มีวันที่ขึ้นทะเบียน (established_date)
UPDATE public.mediation_center_committees cc
SET
  term_start_date = COALESCE(cc.term_start_date, mc.established_date),
  term_end_date = (COALESCE(cc.term_start_date, mc.established_date) + INTERVAL '3 years' - INTERVAL '1 day')::DATE
FROM public.mediation_centers mc
WHERE cc.center_id = mc.id
  AND cc.term_end_date IS NULL
  AND mc.established_date IS NOT NULL
  AND COALESCE(mc.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง');

-- Backfill กรณีที่ 3: คณะทำงานที่ศูนย์ไม่มี established_date แต่มีปีคำสั่งแต่งตั้ง (order_year 4 หลัก)
UPDATE public.mediation_center_committees cc
SET
  term_start_date = COALESCE(cc.term_start_date, public.safe_make_date(cc.order_year::INT - 543, 1, 1)),
  term_end_date = (
    COALESCE(cc.term_start_date, public.safe_make_date(cc.order_year::INT - 543, 1, 1))
    + INTERVAL '3 years' - INTERVAL '1 day'
  )::DATE
FROM public.mediation_centers mc
WHERE cc.center_id = mc.id
  AND cc.term_end_date IS NULL
  AND cc.order_year ~ '^[0-9]{4}$'
  AND cc.order_year::INT BETWEEN 2560 AND 2600
  AND COALESCE(mc.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง');

-- Index ช่วยเร่งความเร็วตัวกรอง "ใกล้หมดวาระใน 90 วัน"
CREATE INDEX IF NOT EXISTS idx_committees_active_term_end_date
  ON public.mediation_center_committees (term_end_date)
  WHERE term_end_date IS NOT NULL AND (term_status IS NULL OR term_status <> 'expired');
