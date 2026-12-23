-- ==============================================================================
-- Migration: Phase 2 Audit Log System & PDPA Protection
-- 1) ตาราง app_registry_audit_logs (append-only, เปิด RLS, ไม่เก็บ citizen_id/token)
-- 2) Trigger บันทึกประวัติอัตโนมัติสำหรับ mediation_centers, committees, assessments, settings
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.app_registry_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_name TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  center_id UUID,
  center_code TEXT,
  province TEXT,
  summary TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.app_registry_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_center_created
  ON public.app_registry_audit_logs (center_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action
  ON public.app_registry_audit_logs (action);

ALTER TABLE public.app_registry_audit_logs ENABLE ROW LEVEL SECURITY;

-- อ่านได้เฉพาะเจ้าหน้าที่ทะเบียนศูนย์ (subadmin เห็นเฉพาะจังหวัดตนเอง, admin เห็นทั้งหมด)
DROP POLICY IF EXISTS "audit_logs_registry_staff_select" ON public.app_registry_audit_logs;
CREATE POLICY "audit_logs_registry_staff_select"
  ON public.app_registry_audit_logs
  FOR SELECT
  USING (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR coalesce(trim(province), '') = ''
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  );

-- อนุญาตเฉพาะ INSERT สำหรับเจ้าหน้าที่ทะเบียนศูนย์ (ไม่อนุญาต UPDATE หรือ DELETE)
DROP POLICY IF EXISTS "audit_logs_registry_staff_insert" ON public.app_registry_audit_logs;
CREATE POLICY "audit_logs_registry_staff_insert"
  ON public.app_registry_audit_logs
  FOR INSERT
  WITH CHECK ((SELECT public.can_manage_master_registry()) = true);

-- Trigger Function บันทึกประวัติการเปลี่ยนแปลงทะเบียนศูนย์อัตโนมัติ (ปลอดภัยตามหลัก PDPA)
CREATE OR REPLACE FUNCTION public.trg_log_registry_audit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_actor_role TEXT;
  v_action TEXT;
  v_entity_type TEXT;
  v_entity_id TEXT;
  v_center_id UUID;
  v_center_code TEXT;
  v_province TEXT;
  v_summary TEXT;
  v_meta JSONB := '{}'::jsonb;
  v_full_name TEXT;
BEGIN
  -- ข้ามการทำงานเบื้องหลังของ Service Role ที่ไม่ได้มาจากเซสชันผู้ใช้ (เช่น สคริปต์ซิงค์)
  -- โดย API ฝั่งเซิร์ฟเวอร์ (เช่น รีเซ็ตรหัสผ่าน/สร้างบัญชี) จะบันทึก Audit Log เองโดยตรง
  IF v_uid IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT coalesce(name, unit_code, email), role
  INTO v_actor_name, v_actor_role
  FROM public.app_user_profiles
  WHERE id = v_uid
  LIMIT 1;

  IF TG_TABLE_NAME = 'mediation_centers' THEN
    v_entity_type := 'center';
    IF TG_OP = 'INSERT' THEN
      v_action := 'center_create';
      v_entity_id := NEW.id::text;
      v_center_id := NEW.id;
      v_center_code := NEW.center_code;
      v_province := NEW.province;
      v_summary := 'บันทึกคำขอจัดตั้งศูนย์ใหม่: ' || coalesce(NEW.name, NEW.center_code);
      v_meta := jsonb_build_object('status', NEW.status, 'center_code', NEW.center_code);
    ELSIF TG_OP = 'UPDATE' THEN
      -- ข้ามกรณีระบบ sync แค่ธง has_qualification/has_score โดยไม่ได้เปลี่ยนสถานะหรือข้อมูลหลัก
      IF OLD.status IS NOT DISTINCT FROM NEW.status
         AND OLD.name IS NOT DISTINCT FROM NEW.name
         AND OLD.center_code IS NOT DISTINCT FROM NEW.center_code
         AND OLD.order_no IS NOT DISTINCT FROM NEW.order_no
         AND OLD.order_year IS NOT DISTINCT FROM NEW.order_year
         AND OLD.order_date_day IS NOT DISTINCT FROM NEW.order_date_day
         AND OLD.order_date_month IS NOT DISTINCT FROM NEW.order_date_month
         AND OLD.order_date_year IS NOT DISTINCT FROM NEW.order_date_year
         AND OLD.termination_order_no IS NOT DISTINCT FROM NEW.termination_order_no
         AND OLD.phone IS NOT DISTINCT FROM NEW.phone
         AND OLD.province IS NOT DISTINCT FROM NEW.province
         AND OLD.district IS NOT DISTINCT FROM NEW.district
         AND OLD.subdistrict IS NOT DISTINCT FROM NEW.subdistrict
         AND OLD.venue_type IS NOT DISTINCT FROM NEW.venue_type
         AND OLD.organization_type IS NOT DISTINCT FROM NEW.organization_type
         AND OLD.photo_url IS NOT DISTINCT FROM NEW.photo_url
         AND OLD.order_pdf_url IS NOT DISTINCT FROM NEW.order_pdf_url
         AND OLD.raw_lat_long IS NOT DISTINCT FROM NEW.raw_lat_long
      THEN
        RETURN NEW;
      END IF;

      v_entity_id := NEW.id::text;
      v_center_id := NEW.id;
      v_center_code := NEW.center_code;
      v_province := NEW.province;

      IF coalesce(trim(OLD.termination_order_no), '') = '' AND coalesce(trim(NEW.termination_order_no), '') <> '' THEN
        v_action := 'center_terminate';
        v_summary := 'บันทึกคำสั่งยุติศูนย์ เลขที่ ' || NEW.termination_order_no || '/' || coalesce(NEW.termination_order_year, '-');
      ELSIF coalesce(OLD.status, '') <> 'ขึ้นทะเบียนแล้ว' AND NEW.status = 'ขึ้นทะเบียนแล้ว' THEN
        v_action := 'center_register';
        v_summary := 'อนุมัติขึ้นทะเบียนศูนย์ คำสั่งที่ ' || coalesce(NEW.order_no, '-') || '/' || coalesce(NEW.order_year, '-');
      ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
        v_action := 'center_status_change';
        v_summary := 'เปลี่ยนสถานะศูนย์จาก "' || coalesce(OLD.status, '-') || '" เป็น "' || coalesce(NEW.status, '-') || '"';
      ELSE
        v_action := 'center_update';
        v_summary := 'แก้ไขข้อมูลทะเบียน/คำสั่งศูนย์: ' || coalesce(NEW.name, NEW.center_code);
      END IF;

      v_meta := jsonb_build_object(
        'old_status', OLD.status,
        'new_status', NEW.status,
        'order_no', NEW.order_no,
        'order_year', NEW.order_year,
        'termination_order_no', NEW.termination_order_no
      );
    ELSIF TG_OP = 'DELETE' THEN
      v_action := 'center_delete';
      v_entity_id := OLD.id::text;
      v_center_id := OLD.id;
      v_center_code := OLD.center_code;
      v_province := OLD.province;
      v_summary := 'ลบข้อมูลศูนย์: ' || coalesce(OLD.name, OLD.center_code);
    END IF;

  ELSIF TG_TABLE_NAME = 'mediation_center_committees' THEN
    v_entity_type := 'committee';
    IF TG_OP = 'INSERT' THEN
      v_full_name := trim(coalesce(NEW.title, '') || coalesce(NEW.first_name, '') || ' ' || coalesce(NEW.last_name, ''));
      v_action := 'committee_add';
      v_entity_id := NEW.id::text;
      v_center_id := NEW.center_id;
      v_province := NEW.province;
      v_summary := 'เพิ่มคณะทำงาน: ' || v_full_name || ' (' || coalesce(NEW.committee_role, 'คณะทำงาน') || ')';
      v_meta := jsonb_build_object('role', NEW.committee_role, 'term_status', NEW.term_status);
    ELSIF TG_OP = 'UPDATE' THEN
      v_full_name := trim(coalesce(NEW.title, '') || coalesce(NEW.first_name, '') || ' ' || coalesce(NEW.last_name, ''));
      v_entity_id := NEW.id::text;
      v_center_id := NEW.center_id;
      v_province := NEW.province;
      IF coalesce(OLD.term_status, '') <> 'deleted' AND NEW.term_status = 'deleted' THEN
        v_action := 'committee_delete';
        v_summary := 'ลบรายชื่อคณะทำงาน: ' || v_full_name || ' (' || coalesce(NEW.committee_role, '-') || ')';
      ELSIF coalesce(OLD.is_verified, false) = false AND coalesce(NEW.is_verified, false) = true THEN
        v_action := 'committee_verify';
        v_summary := 'ยืนยันผ่านการตรวจสอบคณะทำงาน: ' || v_full_name;
      ELSE
        v_action := 'committee_update';
        v_summary := 'แก้ไขข้อมูลคณะทำงาน: ' || v_full_name || ' (' || coalesce(NEW.committee_role, '-') || ')';
      END IF;
      v_meta := jsonb_build_object(
        'old_role', OLD.committee_role,
        'new_role', NEW.committee_role,
        'old_term_status', OLD.term_status,
        'new_term_status', NEW.term_status
      );
    ELSIF TG_OP = 'DELETE' THEN
      v_full_name := trim(coalesce(OLD.title, '') || coalesce(OLD.first_name, '') || ' ' || coalesce(OLD.last_name, ''));
      v_action := 'committee_delete';
      v_entity_id := OLD.id::text;
      v_center_id := OLD.center_id;
      v_province := OLD.province;
      v_summary := 'ลบข้อมูลคณะทำงานถาวร: ' || v_full_name;
    END IF;

    IF v_center_id IS NOT NULL THEN
      SELECT center_code, coalesce(v_province, province) INTO v_center_code, v_province
      FROM public.mediation_centers WHERE id = v_center_id LIMIT 1;
    END IF;

  ELSIF TG_TABLE_NAME = 'mediation_center_assessments' THEN
    v_entity_type := 'assessment';
    IF TG_OP = 'INSERT' THEN
      v_action := 'assessment_create';
      v_entity_id := NEW.id::text;
      v_center_id := NEW.center_id;
      v_center_code := NEW.center_code;
      v_province := NEW.province;
      v_summary := 'บันทึกผล' || CASE WHEN NEW.assessment_type = 'establishment' THEN 'ตรวจตั้ง' ELSE 'ประเมินประจำปี' END
        || ' (ปี ' || coalesce(NEW.fiscal_year, '-') || '): ' || coalesce(NEW.grade_tier, '-');
      v_meta := jsonb_build_object('assessment_type', NEW.assessment_type, 'fiscal_year', NEW.fiscal_year, 'grade_tier', NEW.grade_tier);
    ELSIF TG_OP = 'UPDATE' THEN
      v_action := 'assessment_update';
      v_entity_id := NEW.id::text;
      v_center_id := NEW.center_id;
      v_center_code := NEW.center_code;
      v_province := NEW.province;
      v_summary := 'แก้ไขผล' || CASE WHEN NEW.assessment_type = 'establishment' THEN 'ตรวจตั้ง' ELSE 'ประเมินประจำปี' END
        || ' (ปี ' || coalesce(NEW.fiscal_year, '-') || '): ' || coalesce(NEW.grade_tier, '-');
      v_meta := jsonb_build_object(
        'assessment_type', NEW.assessment_type,
        'old_grade', OLD.grade_tier,
        'new_grade', NEW.grade_tier,
        'fiscal_year', NEW.fiscal_year
      );
    ELSIF TG_OP = 'DELETE' THEN
      v_action := 'assessment_delete';
      v_entity_id := OLD.id::text;
      v_center_id := OLD.center_id;
      v_center_code := OLD.center_code;
      v_province := OLD.province;
      v_summary := 'ลบผล' || CASE WHEN OLD.assessment_type = 'establishment' THEN 'ตรวจตั้ง' ELSE 'ประเมินประจำปี' END
        || ' (ปี ' || coalesce(OLD.fiscal_year, '-') || '): ' || coalesce(OLD.grade_tier, '-');
      v_meta := jsonb_build_object('assessment_type', OLD.assessment_type, 'fiscal_year', OLD.fiscal_year, 'grade_tier', OLD.grade_tier);
    END IF;

  ELSIF TG_TABLE_NAME = 'mediation_registry_settings' THEN
    v_entity_type := 'settings';
    v_action := 'settings_update';
    v_entity_id := '1';
    v_summary := 'อัปเดตการตั้งค่าเกณฑ์มาตรฐานและตัวเลือกระบบทะเบียนศูนย์';
    v_meta := jsonb_build_object('committee_quota', NEW.committee_quota, 'pass_threshold', NEW.pass_threshold);
  ELSE
    RETURN COALESCE(NEW, OLD);
  END IF;

  INSERT INTO public.app_registry_audit_logs (
    actor_id, actor_name, actor_role, action, entity_type, entity_id,
    center_id, center_code, province, summary, metadata
  ) VALUES (
    v_uid, v_actor_name, v_actor_role, v_action, v_entity_type, v_entity_id,
    v_center_id, v_center_code, v_province, v_summary, v_meta
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_mediation_centers ON public.mediation_centers;
CREATE TRIGGER trg_audit_mediation_centers
  AFTER INSERT OR UPDATE OR DELETE ON public.mediation_centers
  FOR EACH ROW EXECUTE FUNCTION public.trg_log_registry_audit();

DROP TRIGGER IF EXISTS trg_audit_mediation_center_committees ON public.mediation_center_committees;
CREATE TRIGGER trg_audit_mediation_center_committees
  AFTER INSERT OR UPDATE OR DELETE ON public.mediation_center_committees
  FOR EACH ROW EXECUTE FUNCTION public.trg_log_registry_audit();

DROP TRIGGER IF EXISTS trg_audit_mediation_center_assessments ON public.mediation_center_assessments;
CREATE TRIGGER trg_audit_mediation_center_assessments
  AFTER INSERT OR UPDATE OR DELETE ON public.mediation_center_assessments
  FOR EACH ROW EXECUTE FUNCTION public.trg_log_registry_audit();

DROP TRIGGER IF EXISTS trg_audit_mediation_registry_settings ON public.mediation_registry_settings;
CREATE TRIGGER trg_audit_mediation_registry_settings
  AFTER INSERT OR UPDATE ON public.mediation_registry_settings
  FOR EACH ROW EXECUTE FUNCTION public.trg_log_registry_audit();
