-- ==============================================================================
-- Migration: ระบบตั้งค่าเกณฑ์ทะเบียนศูนย์ ตัวเลือกสถานที่ สิทธิ์เจ้าหน้าที่ และซ่อมสถานะ
-- ==============================================================================

-- 1. เพิ่มคอลัมน์ไฟล์คำสั่งจัดตั้งศูนย์ (PDF/ลิงก์) ใน mediation_centers
ALTER TABLE public.mediation_centers
  ADD COLUMN IF NOT EXISTS order_pdf_url TEXT;

-- 2. ตารางตั้งค่าเกณฑ์และตัวเลือกระบบทะเบียนศูนย์ (ให้ Admin ปรับเองได้โดยไม่ต้องแก้โค้ด)
CREATE TABLE IF NOT EXISTS public.mediation_registry_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  committee_quota INT NOT NULL DEFAULT 15,
  pass_threshold NUMERIC(5, 2) NOT NULL DEFAULT 50,
  required_roles JSONB NOT NULL DEFAULT '["ประธานคณะทำงาน","รองประธานคณะทำงาน","เหรัญญิกและคณะทำงาน","เลขานุการและคณะทำงาน","คณะทำงาน"]'::jsonb,
  grade_tiers JSONB NOT NULL DEFAULT '[
    {"minScore": 81, "label": "ระดับดีเด่น A"},
    {"minScore": 71, "label": "ระดับดีมาก B"},
    {"minScore": 61, "label": "ระดับดี C"},
    {"minScore": 50.01, "label": "ระดับพอใช้ D"},
    {"minScore": 0, "label": "ระดับต้องพัฒนา E"}
  ]'::jsonb,
  venue_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  establishment_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
  annual_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.mediation_registry_settings ENABLE ROW LEVEL SECURITY;

-- ปรับฟังก์ชันตรวจสอบสิทธิ์จัดการทะเบียนศูนย์ให้สอดคล้องกับฝั่งแอปพลิเคชัน
CREATE OR REPLACE FUNCTION public.can_manage_master_registry()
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
      AND p.status = 'เปิด'
      AND (
        coalesce(p.can_manage_registry, false) = true
        OR (p.role = 'admin' AND coalesce(trim(p.central_group), '') = '')
        OR coalesce(p.central_group, '') LIKE '%กลุ่มงานสนับสนุนศูนย์%'
      )
  );
$$;

-- RLS ของ mediation_registry_settings: ผู้ใช้ที่ล็อกอินอ่านตัวเลือกได้ / เฉพาะ Admin ทะเบียนศูนย์แก้ไขได้
DROP POLICY IF EXISTS "registry_settings_authenticated_read" ON public.mediation_registry_settings;
CREATE POLICY "registry_settings_authenticated_read"
  ON public.mediation_registry_settings
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "registry_settings_admin_write" ON public.mediation_registry_settings;
CREATE POLICY "registry_settings_admin_write"
  ON public.mediation_registry_settings
  FOR ALL
  USING (public.can_manage_master_registry() = true)
  WITH CHECK (public.can_manage_master_registry() = true);

-- จำกัดขอบเขตของ subadmin ที่ได้รับสิทธิ์ทะเบียนศูนย์ให้จัดการเฉพาะจังหวัดตนเอง ส่วน admin จัดการได้ทุกจังหวัด
DROP POLICY IF EXISTS "master_centers_staff_all" ON public.mediation_centers;
CREATE POLICY "master_centers_staff_all"
  ON public.mediation_centers
  FOR ALL
  USING (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  )
  WITH CHECK (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  );

DROP POLICY IF EXISTS "committees_staff_pdpa" ON public.mediation_center_committees;
CREATE POLICY "committees_staff_pdpa"
  ON public.mediation_center_committees
  FOR ALL
  USING (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR coalesce(trim(province), '') = ''
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  )
  WITH CHECK (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR coalesce(trim(province), '') = ''
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  );

DROP POLICY IF EXISTS "assessments_staff_all" ON public.mediation_center_assessments;
CREATE POLICY "assessments_staff_all"
  ON public.mediation_center_assessments
  FOR ALL
  USING (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR coalesce(trim(province), '') = ''
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  )
  WITH CHECK (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR coalesce(trim(province), '') = ''
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  );

-- 3. อัปเดต RPC สรุปยอดทะเบียนศูนย์ (ตัดคณะทำงานที่ถูกลบออก และคืนจำนวนแต่ละแท็บสถานะ)
CREATE OR REPLACE FUNCTION public.get_staff_centers_summary_rpc()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'totalCenters', (SELECT count(*) FROM public.mediation_centers),
    'pendingCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(trim(termination_order_no), '') = ''
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น')
    ),
    'readyCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(trim(termination_order_no), '') = ''
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') IN ('พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง')
    ),
    'activeCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(trim(termination_order_no), '') = ''
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง')
    ),
    'terminatedCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(trim(termination_order_no), '') <> ''
        OR coalesce(status, '') = 'ยุติ'
    ),
    'totalCommittees', (
      SELECT count(*) FROM public.mediation_center_committees
      WHERE coalesce(term_status, 'active') <> 'deleted'
    ),
    'trainedCommittees', (
      SELECT count(*) FROM public.mediation_center_committees
      WHERE coalesce(term_status, 'active') <> 'deleted'
        AND (is_trained_mediator = true OR is_trained_center_committee = true)
    ),
    'establishmentAssessments', (
      SELECT count(*) FROM public.mediation_center_assessments
      WHERE assessment_type = 'establishment'
    ),
    'annualAssessments', (
      SELECT count(*) FROM public.mediation_center_assessments
      WHERE assessment_type = 'annual'
    )
  );
$$;
GRANT EXECUTE ON FUNCTION public.get_staff_centers_summary_rpc() TO authenticated;
