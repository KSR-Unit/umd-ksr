-- Phase 7B: ล็อกการแก้ไขข้อมูลทะเบียนศูนย์ที่ขึ้นทะเบียนแล้ว (สงวนสิทธิ์เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น)
-- อนุญาตให้ระบบเบื้องหลัง (service_role) และตัวอัปเดตสถานะความพร้อม (has_qualification/has_score/is_score_passed) ทำงานได้ตามปกติ

CREATE OR REPLACE FUNCTION public.trg_guard_registered_center_edit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was_registered BOOLEAN;
  v_core_changed BOOLEAN;
BEGIN
  -- อนุญาตการอัปเดตจาก API ฝั่งเซิร์ฟเวอร์ (service_role) หรือสคริปต์ Migration
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  -- ผู้ดูแลระบบสูงสุดแก้ไขได้เสมอ
  IF public.is_super_admin() THEN
    RETURN NEW;
  END IF;

  v_was_registered := COALESCE(OLD.status, '') NOT IN (
    'รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง'
  );

  IF NOT v_was_registered THEN
    RETURN NEW;
  END IF;

  v_core_changed :=
    NEW.name IS DISTINCT FROM OLD.name OR
    NEW.center_code IS DISTINCT FROM OLD.center_code OR
    NEW.owner_ref_code IS DISTINCT FROM OLD.owner_ref_code OR
    NEW.venue_type IS DISTINCT FROM OLD.venue_type OR
    NEW.organization_type IS DISTINCT FROM OLD.organization_type OR
    NEW.center_type_current IS DISTINCT FROM OLD.center_type_current OR
    NEW.address_no IS DISTINCT FROM OLD.address_no OR
    NEW.moo IS DISTINCT FROM OLD.moo OR
    NEW.village_or_building IS DISTINCT FROM OLD.village_or_building OR
    NEW.road_soi IS DISTINCT FROM OLD.road_soi OR
    NEW.subdistrict IS DISTINCT FROM OLD.subdistrict OR
    NEW.district IS DISTINCT FROM OLD.district OR
    NEW.province IS DISTINCT FROM OLD.province OR
    NEW.postcode IS DISTINCT FROM OLD.postcode OR
    NEW.phone IS DISTINCT FROM OLD.phone OR
    NEW.latitude IS DISTINCT FROM OLD.latitude OR
    NEW.longitude IS DISTINCT FROM OLD.longitude OR
    NEW.order_no IS DISTINCT FROM OLD.order_no OR
    NEW.order_year IS DISTINCT FROM OLD.order_year OR
    NEW.order_date_day IS DISTINCT FROM OLD.order_date_day OR
    NEW.order_date_month IS DISTINCT FROM OLD.order_date_month OR
    NEW.order_date_year IS DISTINCT FROM OLD.order_date_year OR
    NEW.order_pdf_url IS DISTINCT FROM OLD.order_pdf_url OR
    NEW.application_day IS DISTINCT FROM OLD.application_day OR
    NEW.application_month IS DISTINCT FROM OLD.application_month OR
    NEW.application_year IS DISTINCT FROM OLD.application_year OR
    NEW.notes IS DISTINCT FROM OLD.notes;

  IF v_core_changed THEN
    RAISE EXCEPTION 'ศูนย์ที่ขึ้นทะเบียนแล้วไม่สามารถแก้ไขข้อมูลทะเบียนศูนย์ได้ (สงวนสิทธิ์เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น)';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_registered_center_edit ON public.mediation_centers;
CREATE TRIGGER trg_guard_registered_center_edit
  BEFORE UPDATE ON public.mediation_centers
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_guard_registered_center_edit();
