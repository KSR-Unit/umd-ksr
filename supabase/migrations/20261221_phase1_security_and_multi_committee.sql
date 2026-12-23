-- ==============================================================================
-- Migration: Phase 1 Security Hardening & Multi-Committee Support per Center
-- 1) เพิ่มวันหมดอายุลิงก์ยืนยันตัวตนคณะทำงาน (verify_token_expires_at)
-- 2) ปรับ current_user_unit_code() และ can_access_center() ให้รองรับบัญชีคณะทำงาน
--    หลายคนต่อ 1 ศูนย์ (unit_code รูปแบบ CM-xxxxxx ที่แชร์ center_code เดียวกัน)
-- 3) ปรับ get_my_center_committees() ให้ดึงจาก auth_user_id / center_code และตัด deleted ออก
-- 4) ปรับ get_center_tracking_rpc() ให้รวมยอดรายงานจากบัญชีคณะทำงาน (CM-%) เข้าศูนย์หลัก
--    โดยไม่สร้างแถวซ้ำในตารางติดตามศูนย์
-- ==============================================================================

-- 1. คอลัมน์วันหมดอายุของลิงก์ยืนยันตัวตน
ALTER TABLE public.mediation_center_committees
  ADD COLUMN IF NOT EXISTS verify_token_expires_at TIMESTAMPTZ;

-- 2. คืนรหัสศูนย์ที่แท้จริงของผู้ใช้ (รองรับทั้งบัญชีหลักของศูนย์และบัญชีคณะทำงาน CM-%)
CREATE OR REPLACE FUNCTION public.current_user_unit_code()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(nullif(trim(center_code), ''), unit_code)
  FROM public.app_user_profiles
  WHERE id = auth.uid()
  LIMIT 1;
$$;

-- 3. รองรับให้คณะทำงานที่ยืนยันตัวตนแล้วในศูนย์เดียวกันเข้าถึงข้อมูลรายงานของศูนย์เดียวกันได้
CREATE OR REPLACE FUNCTION public.can_access_center(target_user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    WHEN auth.uid() = target_user_id THEN true
    WHEN public.get_my_role() = 'admin' THEN true
    WHEN public.get_my_role() = 'subadmin' THEN EXISTS (
      SELECT 1 FROM public.app_user_profiles p
      WHERE p.id = target_user_id
        AND public.normalize_province_name(p.province) = public.get_my_norm_province()
    )
    WHEN public.get_my_role() = 'user' THEN EXISTS (
      SELECT 1
      FROM public.app_user_profiles me
      JOIN public.app_user_profiles target ON target.id = target_user_id
      WHERE me.id = auth.uid()
        AND target.role = 'user'
        AND coalesce(nullif(trim(me.center_code), ''), '') <> ''
        AND (
          coalesce(nullif(trim(target.center_code), ''), target.unit_code) = trim(me.center_code)
          OR (
            coalesce(nullif(trim(me.legacy_center_key), ''), '') <> ''
            AND trim(coalesce(target.legacy_center_key, '')) = trim(me.legacy_center_key)
          )
        )
    )
    ELSE false
  END;
$$;

-- 4. อัปเดต get_my_center_committees() ให้รองรับบัญชีคณะทำงานรายบุคคลและตัดแถวที่ถูกลบออก
CREATE OR REPLACE FUNCTION public.get_my_center_committees()
RETURNS TABLE(
  id UUID,
  title TEXT,
  first_name TEXT,
  last_name TEXT,
  committee_role TEXT,
  phone TEXT,
  citizen_id TEXT,
  auth_user_id UUID,
  term_status TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_unit_code TEXT;
  v_center_code TEXT;
  v_legacy_key TEXT;
  v_name TEXT;
  v_center_id UUID;
  v_rowkey TEXT;
BEGIN
  -- 1) หาจากบัญชีคณะทำงานที่ผูก auth_user_id โดยตรงก่อน
  SELECT c.center_id, c.legacy_center_key
  INTO v_center_id, v_rowkey
  FROM public.mediation_center_committees c
  WHERE c.auth_user_id = auth.uid()
    AND coalesce(c.term_status, 'active') <> 'deleted'
  LIMIT 1;

  -- 2) หากยังไม่พบ ให้หาจาก app_user_profiles (center_code / legacy_center_key / unit_code / name)
  IF v_center_id IS NULL THEN
    SELECT p.unit_code, p.center_code, p.legacy_center_key, p.name
    INTO v_unit_code, v_center_code, v_legacy_key, v_name
    FROM public.app_user_profiles p
    WHERE p.id = auth.uid()
    LIMIT 1;

    SELECT m.id, m.legacy_rowkey
    INTO v_center_id, v_rowkey
    FROM public.mediation_centers m
    WHERE (coalesce(trim(v_center_code), '') <> '' AND m.center_code = trim(v_center_code))
       OR (coalesce(trim(v_legacy_key), '') <> '' AND m.legacy_rowkey = trim(v_legacy_key))
       OR (coalesce(trim(v_unit_code), '') <> '' AND m.center_code = trim(v_unit_code))
       OR (v_name IS NOT NULL AND (
         m.name = v_name
         OR (m.center_code IS NOT NULL AND v_name LIKE '%' || m.center_code || '%')
       ))
    LIMIT 1;
  ELSIF v_rowkey IS NULL THEN
    SELECT m.legacy_rowkey INTO v_rowkey
    FROM public.mediation_centers m
    WHERE m.id = v_center_id
    LIMIT 1;
  END IF;

  IF v_center_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT c.id, c.title, c.first_name, c.last_name, c.committee_role,
         c.phone, c.citizen_id, c.auth_user_id, c.term_status
  FROM public.mediation_center_committees c
  WHERE coalesce(c.term_status, 'active') <> 'deleted'
    AND (
      c.center_id = v_center_id
      OR (coalesce(trim(v_rowkey), '') <> '' AND c.legacy_center_key = v_rowkey)
    )
  ORDER BY c.term_status ASC NULLS LAST, c.first_name ASC NULLS LAST;
END;
$$;

-- 5. อัปเดต get_center_tracking_rpc() ไม่ให้บัญชีคณะทำงานรายบุคคล (CM-%) ปรากฏเป็นศูนย์ซ้ำ
--    แต่รวมยอดรายงานและรายงานไม่มีผลงานของคณะทำงานเข้าศูนย์ต้นสังกัดโดยอัตโนมัติ
CREATE OR REPLACE FUNCTION public.get_center_tracking_rpc(p_month INTEGER, p_year_be INTEGER)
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
SET search_path = public
AS $$
  WITH bounds AS (
    SELECT
      make_date(p_year_be - 543, p_month, 1) AS start_dt,
      (make_date(p_year_be - 543, p_month, 1) + INTERVAL '1 month - 1 day')::date AS end_dt
  ),
  raw_reports AS (
    SELECT m.user_id FROM public.mediation_meetings m, bounds b WHERE m.status = 'Active' AND m.meeting_date BETWEEN b.start_dt AND b.end_dt
    UNION ALL
    SELECT a.user_id FROM public.mediation_activities a, bounds b WHERE a.status = 'Active' AND a.activity_date BETWEEN b.start_dt AND b.end_dt
    UNION ALL
    SELECT t.user_id FROM public.mediation_trainings t, bounds b WHERE t.status = 'Active' AND t.training_date BETWEEN b.start_dt AND b.end_dt
    UNION ALL
    SELECT e.user_id FROM public.dispute_ems_reports e, bounds b WHERE e.status = 'Active' AND e.end_date_mediation BETWEEN b.start_dt AND b.end_dt
    UNION ALL
    SELECT l.user_id FROM public.dispute_other_laws l, bounds b WHERE l.status = 'Active' AND l.report_date BETWEEN b.start_dt AND b.end_dt
  ),
  monthly_by_key AS (
    SELECT
      coalesce(nullif(trim(up.center_code), ''), up.unit_code) AS center_key,
      count(*) AS cnt
    FROM raw_reports rr
    JOIN public.app_user_profiles up ON up.id = rr.user_id
    GROUP BY 1
  )
  SELECT
    p.id,
    p.unit_code,
    coalesce(p.name, p.unit_code) AS name,
    coalesce(p.province, '-') AS province,
    coalesce(p.district, '-') AS district,
    coalesce(p.subdistrict, '-') AS subdistrict,
    coalesce(p.phone, '-') AS phone,
    coalesce(mk.cnt, 0) AS report_count,
    z.reporter_name AS zero_reporter_name,
    z.reporter_position AS zero_reporter_position,
    z.reporter_phone AS zero_reporter_phone,
    z.created_at AS zero_created_at
  FROM public.app_user_profiles p
  LEFT JOIN monthly_by_key mk
    ON mk.center_key = coalesce(nullif(trim(p.center_code), ''), p.unit_code)
  LEFT JOIN LATERAL (
    SELECT zr.reporter_name, zr.reporter_position, zr.reporter_phone, zr.created_at
    FROM public.mediation_zero_reports zr
    JOIN public.app_user_profiles zp ON zp.id = zr.user_id
    WHERE zr.month = p_month
      AND zr.year = p_year_be
      AND zr.status = 'Active'
      AND (
        zr.user_id = p.id
        OR coalesce(nullif(trim(zp.center_code), ''), zp.unit_code) = coalesce(nullif(trim(p.center_code), ''), p.unit_code)
      )
    ORDER BY zr.created_at DESC
    LIMIT 1
  ) z ON true
  WHERE p.role = 'user'
    AND p.status = 'เปิด'
    AND p.unit_code NOT LIKE 'CM-%'
  ORDER BY coalesce(p.province, '-') ASC, p.unit_code ASC;
$$;
GRANT EXECUTE ON FUNCTION public.get_center_tracking_rpc(INT, INT) TO authenticated;
