-- ==============================================================================
-- Migration: Phase 10 - Single Source of Truth, Terminated Center Lock,
--            Committee/Center Photos, Center Shared Email, and Tracking RPC
-- ==============================================================================

-- 1. เพิ่มคอลัมน์ที่ยังขาดในฐานทะเบียนศูนย์และโปรไฟล์เจ้าหน้าที่ SSO
ALTER TABLE public.mediation_centers
  ADD COLUMN IF NOT EXISTS email TEXT;

ALTER TABLE public.mediation_center_committees
  ADD COLUMN IF NOT EXISTS photo_url TEXT;

-- เก็บ avatar_url บน app_user_profiles เฉพาะบัญชีเจ้าหน้าที่ที่ซิงก์จาก All KSR SSO
ALTER TABLE public.app_user_profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- 2. ฟังก์ชันกลางตรวจสอบเลขประกาศ/คำสั่งจริง (ไม่ว่าง ไม่เป็น 0 ไม่ติดลบ)
CREATE OR REPLACE FUNCTION public.is_real_order_no(val TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT val IS NOT NULL
    AND trim(val) <> ''
    AND left(trim(val), 1) <> '-'
    AND trim(val) <> '0';
$$;

-- 3. Trigger แหล่งข้อมูลหลักเดียว: mediation_centers -> app_user_profiles
--    - เมื่อข้อมูลกลางของศูนย์เปลี่ยน สะท้อนลงบัญชีหลักและบัญชีคณะทำงาน (CM-%) อัตโนมัติ
--    - ไม่เปิดบัญชีกลางเดิม (status = 'ปิด') คืนอัตโนมัติ (ป้องกันกรณีประธานย้ายไปใช้บัญชีส่วนตัวแล้ว)
--    - เมื่อศูนย์ได้รับเลขคำสั่งยุติจริง ปิดบัญชีทั้งหมดของศูนย์นั้นทันที
CREATE OR REPLACE FUNCTION public.sync_center_to_user_profiles()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm_new_code TEXT := replace(lower(trim(coalesce(NEW.center_code, ''))), ' ', '');
  v_norm_old_code TEXT := replace(lower(trim(coalesce(OLD.center_code, ''))), ' ', '');
  v_new_rowkey TEXT := trim(coalesce(NEW.legacy_rowkey, ''));
  v_old_rowkey TEXT := trim(coalesce(OLD.legacy_rowkey, ''));
  v_is_terminated BOOLEAN := public.is_real_order_no(NEW.termination_order_no);
BEGIN
  -- 3.1 อัปเดตบัญชีหลักเดิมของศูนย์ (unit_code NOT LIKE 'CM-%')
  UPDATE public.app_user_profiles p
  SET
    name = coalesce(nullif(trim(NEW.name), ''), p.name),
    province = coalesce(nullif(trim(NEW.province), ''), p.province),
    district = coalesce(nullif(trim(NEW.district), ''), p.district),
    subdistrict = coalesce(nullif(trim(NEW.subdistrict), ''), p.subdistrict),
    phone = CASE WHEN NEW.phone IS DISTINCT FROM OLD.phone THEN NEW.phone ELSE p.phone END,
    center_code = coalesce(nullif(trim(NEW.center_code), ''), p.center_code),
    status = CASE WHEN v_is_terminated THEN 'ปิด' ELSE p.status END,
    updated_at = now()
  WHERE p.role = 'user'
    AND p.unit_code NOT LIKE 'CM-%'
    AND (
      (v_new_rowkey <> '' AND trim(coalesce(p.legacy_center_key, '')) = v_new_rowkey)
      OR (v_old_rowkey <> '' AND trim(coalesce(p.legacy_center_key, '')) = v_old_rowkey)
      OR (v_norm_new_code <> '' AND replace(lower(trim(coalesce(p.center_code, p.unit_code, ''))), ' ', '') = v_norm_new_code)
      OR (v_norm_old_code <> '' AND replace(lower(trim(coalesce(p.center_code, p.unit_code, ''))), ' ', '') = v_norm_old_code)
    );

  -- 3.2 อัปเดตบัญชีคณะทำงานรายบุคคล (CM-%) เฉพาะชื่อศูนย์/พื้นที่/รหัสศูนย์ (คงเบอร์โทรส่วนตัวเดิมไว้)
  UPDATE public.app_user_profiles p
  SET
    name = coalesce(nullif(trim(NEW.name), ''), p.name),
    province = coalesce(nullif(trim(NEW.province), ''), p.province),
    district = coalesce(nullif(trim(NEW.district), ''), p.district),
    subdistrict = coalesce(nullif(trim(NEW.subdistrict), ''), p.subdistrict),
    center_code = coalesce(nullif(trim(NEW.center_code), ''), p.center_code),
    status = CASE WHEN v_is_terminated THEN 'ปิด' ELSE p.status END,
    updated_at = now()
  WHERE p.role = 'user'
    AND p.unit_code LIKE 'CM-%'
    AND (
      (v_new_rowkey <> '' AND trim(coalesce(p.legacy_center_key, '')) = v_new_rowkey)
      OR (v_old_rowkey <> '' AND trim(coalesce(p.legacy_center_key, '')) = v_old_rowkey)
      OR (v_norm_new_code <> '' AND replace(lower(trim(coalesce(p.center_code, ''))), ' ', '') = v_norm_new_code)
      OR (v_norm_old_code <> '' AND replace(lower(trim(coalesce(p.center_code, ''))), ' ', '') = v_norm_old_code)
      OR p.id IN (
        SELECT c.auth_user_id FROM public.mediation_center_committees c
        WHERE c.center_id = NEW.id AND c.auth_user_id IS NOT NULL
      )
    );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_center_to_profiles ON public.mediation_centers;
CREATE TRIGGER trg_sync_center_to_profiles
  AFTER UPDATE OF name, province, district, subdistrict, phone, status, termination_order_no, center_code
  ON public.mediation_centers
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_center_to_user_profiles();

-- 4. Trigger แหล่งข้อมูลหลักเดียว: mediation_center_committees -> app_user_profiles (เฉพาะบัญชี CM-%)
--    - ซิงก์เบอร์มือถือส่วนตัวเพื่อรองรับระบบลืมรหัสผ่าน
--    - ปิดบัญชีส่วนตัวอัตโนมัติทันทีเมื่อพ้นวาระ (expired) หรือถูกลบ (deleted)
CREATE OR REPLACE FUNCTION public.sync_committee_to_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.auth_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.app_user_profiles p
  SET
    phone = CASE WHEN NEW.phone IS DISTINCT FROM OLD.phone THEN NEW.phone ELSE p.phone END,
    status = CASE WHEN coalesce(NEW.term_status, 'active') IN ('expired', 'deleted') THEN 'ปิด' ELSE p.status END,
    updated_at = now()
  WHERE p.id = NEW.auth_user_id
    AND p.role = 'user'
    AND p.unit_code LIKE 'CM-%';

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_committee_to_profile ON public.mediation_center_committees;
CREATE TRIGGER trg_sync_committee_to_profile
  AFTER UPDATE OF phone, term_status
  ON public.mediation_center_committees
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_committee_to_user_profile();

-- 5. ปรับข้อมูลจริงให้ตรงฐานทะเบียนศูนย์ (Idempotent)
-- 5.1 ปรับ status = 'ยุติ' เฉพาะศูนย์ที่มีเลขคำสั่งยุติจริง
UPDATE public.mediation_centers
SET status = 'ยุติ', updated_at = now()
WHERE public.is_real_order_no(termination_order_no)
  AND coalesce(status, '') <> 'ยุติ';

-- 5.2 ปิดบัญชีเฉพาะศูนย์ที่มีเลขคำสั่งยุติจริงเท่านั้น (คงข้อมูลและสถิติย้อนหลัง 100%)
UPDATE public.app_user_profiles p
SET status = 'ปิด', updated_at = now()
WHERE p.role = 'user'
  AND coalesce(p.status, 'เปิด') <> 'ปิด'
  AND EXISTS (
    SELECT 1
    FROM public.mediation_centers m
    WHERE public.is_real_order_no(m.termination_order_no)
      AND (
        (trim(coalesce(m.legacy_rowkey, '')) <> '' AND trim(coalesce(p.legacy_center_key, '')) = trim(m.legacy_rowkey))
        OR (
          trim(coalesce(m.center_code, '')) <> ''
          AND replace(lower(trim(coalesce(p.center_code, p.unit_code, ''))), ' ', '') = replace(lower(trim(m.center_code)), ' ', '')
        )
      )
  );

-- 5.3 ซิงก์ชื่อศูนย์ ที่ตั้ง และเบอร์โทรกลางจากทะเบียนศูนย์ที่เปิดดำเนินการจริง -> บัญชีศูนย์หลัก
WITH active_centers AS (
  SELECT
    m.id,
    m.center_code,
    m.legacy_rowkey,
    m.name,
    m.province,
    m.district,
    m.subdistrict,
    m.phone,
    replace(lower(trim(coalesce(m.center_code, ''))), ' ', '') AS norm_code
  FROM public.mediation_centers m
  WHERE public.is_real_order_no(m.order_no)
    AND NOT public.is_real_order_no(m.termination_order_no)
)
UPDATE public.app_user_profiles p
SET
  name = coalesce(nullif(trim(ac.name), ''), p.name),
  province = coalesce(nullif(trim(ac.province), ''), p.province),
  district = coalesce(nullif(trim(ac.district), ''), p.district),
  subdistrict = coalesce(nullif(trim(ac.subdistrict), ''), p.subdistrict),
  phone = coalesce(nullif(trim(ac.phone), ''), p.phone),
  center_code = coalesce(nullif(trim(ac.center_code), ''), p.center_code),
  updated_at = now()
FROM active_centers ac
WHERE p.role = 'user'
  AND p.unit_code NOT LIKE 'CM-%'
  AND (
    (trim(coalesce(ac.legacy_rowkey, '')) <> '' AND trim(coalesce(p.legacy_center_key, '')) = trim(ac.legacy_rowkey))
    OR (ac.norm_code <> '' AND replace(lower(trim(coalesce(p.center_code, p.unit_code, ''))), ' ', '') = ac.norm_code)
  )
  AND (
    p.name IS DISTINCT FROM coalesce(nullif(trim(ac.name), ''), p.name)
    OR p.phone IS DISTINCT FROM coalesce(nullif(trim(ac.phone), ''), p.phone)
    OR p.province IS DISTINCT FROM coalesce(nullif(trim(ac.province), ''), p.province)
    OR p.district IS DISTINCT FROM coalesce(nullif(trim(ac.district), ''), p.district)
    OR p.subdistrict IS DISTINCT FROM coalesce(nullif(trim(ac.subdistrict), ''), p.subdistrict)
    OR p.center_code IS DISTINCT FROM coalesce(nullif(trim(ac.center_code), ''), p.center_code)
  );

-- 6. ปรับ get_center_tracking_rpc() ให้ยึดฐานศูนย์ที่ขึ้นทะเบียนและยังเปิดดำเนินการจริง
--    (ไม่หลุดจากรายการแม้ปิดบัญชีกลางเดิม U-xxxx หลังประธานย้ายไปใช้บัญชีส่วนตัว CM-%)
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
SECURITY DEFINER
SET search_path = public
AS $$
  WITH caller AS (
    SELECT
      p.role,
      public.normalize_province_name(p.province) AS norm_province
    FROM public.app_user_profiles p
    WHERE p.id = auth.uid()
    LIMIT 1
  ),
  bounds AS (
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
  active_centers AS MATERIALIZED (
    SELECT
      m.id,
      m.center_code,
      coalesce(nullif(trim(m.name), ''), m.center_code) AS name,
      coalesce(nullif(trim(m.province), ''), '-') AS province,
      coalesce(nullif(trim(m.district), ''), '-') AS district,
      coalesce(nullif(trim(m.subdistrict), ''), '-') AS subdistrict,
      coalesce(nullif(trim(m.phone), ''), '-') AS phone,
      replace(lower(trim(coalesce(m.center_code, ''))), ' ', '') AS norm_code,
      trim(coalesce(m.legacy_rowkey, '')) AS legacy_key
    FROM public.mediation_centers m
    CROSS JOIN caller c
    WHERE public.is_real_order_no(m.order_no)
      AND NOT public.is_real_order_no(m.termination_order_no)
      AND coalesce(m.status, '') <> 'ยุติ'
      AND (
        c.role = 'admin'
        OR (c.role = 'subadmin' AND public.normalize_province_name(m.province) = c.norm_province)
      )
  ),
  profile_to_center AS MATERIALIZED (
    SELECT DISTINCT ON (user_id)
      user_id,
      center_id
    FROM (
      SELECT
        up.id AS user_id,
        ac.id AS center_id,
        1 AS prio
      FROM public.app_user_profiles up
      JOIN active_centers ac
        ON ac.legacy_key <> ''
       AND trim(coalesce(up.legacy_center_key, '')) = ac.legacy_key
      WHERE up.role = 'user'
      UNION ALL
      SELECT
        up.id AS user_id,
        ac.id AS center_id,
        2 AS prio
      FROM public.app_user_profiles up
      JOIN active_centers ac
        ON ac.norm_code <> ''
       AND replace(lower(trim(coalesce(nullif(trim(up.center_code), ''), up.unit_code, ''))), ' ', '') = ac.norm_code
      WHERE up.role = 'user'
    ) m
    ORDER BY user_id, prio ASC
  ),
  monthly_by_center AS MATERIALIZED (
    SELECT
      pc.center_id,
      count(*) AS cnt
    FROM raw_reports rr
    JOIN profile_to_center pc ON pc.user_id = rr.user_id
    GROUP BY pc.center_id
  ),
  zero_by_center AS MATERIALIZED (
    SELECT DISTINCT ON (pc.center_id)
      pc.center_id,
      zr.reporter_name,
      zr.reporter_position,
      zr.reporter_phone,
      zr.created_at
    FROM public.mediation_zero_reports zr
    JOIN profile_to_center pc ON pc.user_id = zr.user_id
    WHERE zr.month = p_month
      AND zr.year = p_year_be
      AND zr.status = 'Active'
    ORDER BY pc.center_id, zr.created_at DESC
  )
  SELECT
    ac.id,
    ac.center_code AS unit_code,
    ac.name,
    ac.province,
    ac.district,
    ac.subdistrict,
    ac.phone,
    coalesce(mc.cnt, 0) AS report_count,
    zc.reporter_name AS zero_reporter_name,
    zc.reporter_position AS zero_reporter_position,
    zc.reporter_phone AS zero_reporter_phone,
    zc.created_at AS zero_created_at
  FROM active_centers ac
  LEFT JOIN monthly_by_center mc ON mc.center_id = ac.id
  LEFT JOIN zero_by_center zc ON zc.center_id = ac.id
  ORDER BY ac.province ASC, ac.center_code ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_center_tracking_rpc(INT, INT) TO authenticated;

-- 7. อัปเดต get_my_center_committees() ให้คืนค่า photo_url และ email จากตารางคณะทำงานด้วย
DROP FUNCTION IF EXISTS public.get_my_center_committees();
CREATE FUNCTION public.get_my_center_committees()
RETURNS TABLE(
  id UUID,
  title TEXT,
  first_name TEXT,
  last_name TEXT,
  committee_role TEXT,
  phone TEXT,
  email TEXT,
  photo_url TEXT,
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
  SELECT c.center_id, c.legacy_center_key
  INTO v_center_id, v_rowkey
  FROM public.mediation_center_committees c
  WHERE c.auth_user_id = auth.uid()
    AND coalesce(c.term_status, 'active') <> 'deleted'
  ORDER BY (coalesce(c.term_status, 'active') = 'active') DESC, c.updated_at DESC NULLS LAST
  LIMIT 1;

  IF v_center_id IS NULL THEN
    SELECT p.unit_code, p.center_code, p.legacy_center_key, p.name
    INTO v_unit_code, v_center_code, v_legacy_key, v_name
    FROM public.app_user_profiles p
    WHERE p.id = auth.uid()
    LIMIT 1;

    IF v_center_id IS NULL AND coalesce(trim(v_legacy_key), '') <> '' THEN
      SELECT m.id, m.legacy_rowkey
      INTO v_center_id, v_rowkey
      FROM public.mediation_centers m
      WHERE m.legacy_rowkey = trim(v_legacy_key)
      LIMIT 1;
    END IF;

    IF v_center_id IS NULL AND coalesce(trim(v_center_code), '') <> '' THEN
      SELECT m.id, m.legacy_rowkey
      INTO v_center_id, v_rowkey
      FROM public.mediation_centers m
      WHERE m.center_code = trim(v_center_code)
         OR replace(lower(trim(m.center_code)), ' ', '') = replace(lower(trim(v_center_code)), ' ', '')
      ORDER BY (m.center_code = trim(v_center_code)) DESC
      LIMIT 1;
    END IF;

    IF v_center_id IS NULL AND coalesce(trim(v_unit_code), '') <> '' THEN
      SELECT m.id, m.legacy_rowkey
      INTO v_center_id, v_rowkey
      FROM public.mediation_centers m
      WHERE m.center_code = trim(v_unit_code)
         OR replace(lower(trim(m.center_code)), ' ', '') = replace(lower(trim(v_unit_code)), ' ', '')
      ORDER BY (m.center_code = trim(v_unit_code)) DESC
      LIMIT 1;
    END IF;

    IF v_center_id IS NULL AND coalesce(trim(v_name), '') <> '' THEN
      SELECT m.id, m.legacy_rowkey
      INTO v_center_id, v_rowkey
      FROM public.mediation_centers m
      WHERE m.name = trim(v_name)
         OR (
           length(trim(coalesce(m.center_code, ''))) >= 8
           AND m.center_code ~ '[0-9]{4}'
           AND v_name LIKE '%' || trim(m.center_code) || '%'
         )
      ORDER BY (m.name = trim(v_name)) DESC, length(trim(coalesce(m.center_code, ''))) DESC
      LIMIT 1;
    END IF;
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
         c.phone, c.email, c.photo_url, c.citizen_id, c.auth_user_id, c.term_status
  FROM public.mediation_center_committees c
  WHERE coalesce(c.term_status, 'active') <> 'deleted'
    AND coalesce(trim(c.first_name), '') <> '-'
    AND (
      c.center_id = v_center_id
      OR (coalesce(trim(v_rowkey), '') <> '' AND c.legacy_center_key = v_rowkey)
    )
  ORDER BY c.term_status ASC NULLS LAST, c.first_name ASC NULLS LAST;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_center_committees() TO authenticated;
