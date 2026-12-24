-- Phase 8: แก้ Trigger trg_guard_past_assessments ไม่ให้นับเลข order_no ติดลบ (เช่น -671, -80, -99)
-- ของศูนย์ในแท็บ 2 (รอออกประกาศ/คำสั่ง) ว่าเป็นศูนย์ขึ้นทะเบียนแล้ว เพื่อให้ย้อนขั้นลบผลประเมินตั้งศูนย์ได้
-- และป้องกันไม่ให้ลบผลประเมินตั้งศูนย์หากศูนย์ยังอยู่ในตะกร้าชุดเสนอลงนาม (draft / submitted)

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
  v_in_open_batch BOOLEAN := false;
BEGIN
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
      SELECT
        (
          coalesce(mc.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง')
          OR (
            coalesce(trim(mc.order_no), '') <> ''
            AND coalesce(trim(mc.order_no), '') <> '0'
            AND trim(mc.order_no) NOT LIKE '-%'
          )
        ),
        EXISTS (
          SELECT 1
          FROM public.mediation_order_batches b
          WHERE b.id = mc.draft_registration_batch_id
            AND b.batch_status IN ('draft', 'submitted')
        )
      INTO v_is_registered, v_in_open_batch
      FROM public.mediation_centers mc
      WHERE mc.id = OLD.center_id
      LIMIT 1;
    END IF;

    IF coalesce(v_is_registered, false) THEN
      RAISE EXCEPTION 'ไม่อนุญาตให้แก้ไขหรือลบผลตรวจตั้งของศูนย์ที่ขึ้นทะเบียนแล้ว (เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น)';
    END IF;

    IF TG_OP = 'DELETE' AND coalesce(v_in_open_batch, false) THEN
      RAISE EXCEPTION 'ศูนย์นี้อยู่ในชุดเสนอลงนามแล้ว กรุณานำออกจากชุดเสนอลงนามก่อนลบผลประเมินตั้งศูนย์';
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

-- ซ่อนแถวว่างขยะจากชีทเดิมที่มีเฉพาะขีด ("-" / ".") ทั้งชื่อและนามสกุล (ไม่กระทบพระภิกษุที่มีสมณศักดิ์ในช่องชื่อจริง)
UPDATE public.mediation_center_committees
SET
  term_status = 'deleted',
  updated_at = NOW()
WHERE auth_user_id IS NULL
  AND COALESCE(term_status, 'active') <> 'deleted'
  AND trim(COALESCE(first_name, '')) ~ '^[-–—.*\s]+$'
  AND trim(COALESCE(last_name, '')) ~ '^[-–—.*\s]+$';

