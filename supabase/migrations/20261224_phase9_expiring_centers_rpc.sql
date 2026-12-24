-- Phase 9: ฟังก์ชันดึงรายชื่อศูนย์ที่คณะทำงานใกล้ครบวาระภายใน 90 วัน หรือเลยกำหนดต่อวาระแล้ว
-- ใช้ SECURITY DEFINER + ตรวจสิทธิ์ caller ครั้งเดียว (admin ดูทั้งหมด, subadmin เฉพาะจังหวัดตนเอง)
-- คำนวณยอดนับและแบ่งหน้าในสแกนเดียวเพื่อความเร็ว < 200ms

CREATE OR REPLACE FUNCTION public.get_expiring_extension_centers_rpc(
  p_mode TEXT DEFAULT 'expiring_90d',
  p_province TEXT DEFAULT '',
  p_search TEXT DEFAULT '',
  p_limit INT DEFAULT 20,
  p_offset INT DEFAULT 0
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH caller AS (
    SELECT
      p.role,
      p.can_manage_registry,
      p.central_group,
      public.normalize_province_name(p.province) AS norm_province
    FROM public.app_user_profiles p
    WHERE p.id = auth.uid()
    LIMIT 1
  ),
  params AS (
    SELECT
      (NOW() AT TIME ZONE 'Asia/Bangkok')::DATE AS today_dt,
      ((NOW() AT TIME ZONE 'Asia/Bangkok')::DATE + 90) AS in90_dt,
      NULLIF(trim(COALESCE(p_province, '')), '') AS prov,
      NULLIF(trim(COALESCE(p_search, '')), '') AS term
  ),
  agg AS (
    SELECT
      mc.id,
      mc.center_code,
      mc.name,
      mc.province,
      mc.district,
      mc.subdistrict,
      mc.phone,
      mc.order_no,
      mc.order_year,
      count(*)::INT AS active_members,
      count(*) FILTER (WHERE cc.term_end_date BETWEEN pr.today_dt AND pr.in90_dt)::INT AS exp90_cnt,
      count(*) FILTER (WHERE cc.term_end_date < pr.today_dt)::INT AS past_cnt,
      min(cc.term_end_date) FILTER (WHERE cc.term_end_date BETWEEN pr.today_dt AND pr.in90_dt) AS exp90_min_dt,
      min(cc.term_end_date) FILTER (WHERE cc.term_end_date < pr.today_dt) AS past_min_dt
    FROM public.mediation_centers mc
    CROSS JOIN caller c
    CROSS JOIN params pr
    JOIN public.mediation_center_committees cc
      ON cc.center_id = mc.id
     AND COALESCE(cc.term_status, 'active') NOT IN ('expired', 'deleted')
     AND cc.first_name <> '-'
     AND cc.term_end_date IS NOT NULL
    WHERE (
        c.role = 'admin'
        OR (c.role = 'subadmin' AND public.normalize_province_name(mc.province) = c.norm_province)
      )
      AND (COALESCE(trim(mc.termination_order_no), '') = '' OR trim(mc.termination_order_no) LIKE '-%')
      AND COALESCE(mc.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง', 'ยุติ')
      AND COALESCE(mc.has_pending_extension, false) = false
      AND (pr.prov IS NULL OR mc.province = pr.prov)
      AND (
        pr.term IS NULL
        OR mc.name ILIKE '%' || pr.term || '%'
        OR mc.center_code ILIKE '%' || pr.term || '%'
        OR mc.subdistrict ILIKE '%' || pr.term || '%'
        OR mc.district ILIKE '%' || pr.term || '%'
        OR mc.province ILIKE '%' || pr.term || '%'
      )
    GROUP BY mc.id, mc.center_code, mc.name, mc.province, mc.district, mc.subdistrict, mc.phone, mc.order_no, mc.order_year
  ),
  filtered AS (
    SELECT
      id,
      center_code,
      name,
      province,
      district,
      subdistrict,
      phone,
      order_no,
      order_year,
      active_members,
      CASE WHEN p_mode = 'past_due' THEN past_cnt ELSE exp90_cnt END AS affected_members,
      CASE WHEN p_mode = 'past_due' THEN past_min_dt ELSE exp90_min_dt END AS earliest_term_end
    FROM agg
    WHERE (p_mode = 'past_due' AND past_cnt > 0)
       OR (p_mode <> 'past_due' AND exp90_cnt > 0)
  ),
  paged AS (
    SELECT *
    FROM filtered
    ORDER BY earliest_term_end ASC NULLS LAST, province ASC, center_code ASC
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 20), 100))
    OFFSET GREATEST(0, COALESCE(p_offset, 0))
  )
  SELECT jsonb_build_object(
    'expiring90dCenters', COALESCE((SELECT count(*)::INT FROM agg WHERE exp90_cnt > 0), 0),
    'pastDueCenters', COALESCE((SELECT count(*)::INT FROM agg WHERE past_cnt > 0), 0),
    'total', COALESCE((SELECT count(*)::INT FROM filtered), 0),
    'rows', COALESCE((SELECT jsonb_agg(to_jsonb(paged)) FROM paged), '[]'::jsonb)
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_expiring_extension_centers_rpc(TEXT, TEXT, TEXT, INT, INT) TO authenticated;
