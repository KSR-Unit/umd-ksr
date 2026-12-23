-- Optimize get_center_tracking_rpc:
-- 1) Replace per-row LATERAL OR join with single-pass DISTINCT ON CTE (zero_by_key)
-- 2) Use SECURITY DEFINER with explicit caller role/province check once instead of
--    invoking can_access_center() RLS thousands of times per query (which caused
--    statement timeouts on PostgREST for admin users).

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
  monthly_by_key AS (
    SELECT
      coalesce(nullif(trim(up.center_code), ''), up.unit_code) AS center_key,
      count(*) AS cnt
    FROM raw_reports rr
    JOIN public.app_user_profiles up ON up.id = rr.user_id
    GROUP BY 1
  ),
  zero_by_key AS (
    SELECT DISTINCT ON (coalesce(nullif(trim(zp.center_code), ''), zp.unit_code))
      coalesce(nullif(trim(zp.center_code), ''), zp.unit_code) AS center_key,
      zr.reporter_name,
      zr.reporter_position,
      zr.reporter_phone,
      zr.created_at
    FROM public.mediation_zero_reports zr
    JOIN public.app_user_profiles zp ON zp.id = zr.user_id
    WHERE zr.month = p_month
      AND zr.year = p_year_be
      AND zr.status = 'Active'
    ORDER BY coalesce(nullif(trim(zp.center_code), ''), zp.unit_code), zr.created_at DESC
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
  CROSS JOIN caller c
  LEFT JOIN monthly_by_key mk
    ON mk.center_key = coalesce(nullif(trim(p.center_code), ''), p.unit_code)
  LEFT JOIN zero_by_key z
    ON z.center_key = coalesce(nullif(trim(p.center_code), ''), p.unit_code)
  WHERE p.role = 'user'
    AND p.status = 'เปิด'
    AND p.unit_code NOT LIKE 'CM-%'
    AND (
      c.role = 'admin'
      OR (c.role = 'subadmin' AND public.normalize_province_name(p.province) = c.norm_province)
    )
  ORDER BY coalesce(p.province, '-') ASC, p.unit_code ASC;
$$;

GRANT EXECUTE ON FUNCTION public.get_center_tracking_rpc(INT, INT) TO authenticated;
