-- ==============================================================================
-- Migration: เพิ่มความเร็ว RPC ประเมินประจำปี + เกณฑ์ตัดรอบปีปฏิทินและคัดผล "ยุติ" ออก
-- 1) เปลี่ยนเป็น SECURITY DEFINER ตรวจสิทธิ์ caller ครั้งเดียว + MATERIALIZED Hash Join
-- 2) ตัดรอบศูนย์ใหม่ตามปีปฏิทิน: รอบประเมินปี Y นับเฉพาะศูนย์ที่ขึ้นทะเบียนก่อนปี Y
--    (order_year < Y) ส่วนศูนย์ตั้งใหม่ปี Y จะเข้าเป้าประเมินรอบแรกในปี Y+1 อัตโนมัติ
-- 3) ศูนย์ที่บันทึกผลประเมินปีนั้นเป็น "ยุติ" ถูกคัดออกจากเป้าหมายและคิวรอประเมินปีนั้น
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_assessments_type_year
  ON public.mediation_center_assessments (assessment_type, fiscal_year);

CREATE OR REPLACE FUNCTION public.get_annual_assessment_summary_rpc(
  p_fiscal_year TEXT DEFAULT '',
  p_province TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH params AS (
    SELECT
      CASE WHEN trim(coalesce(p_fiscal_year, '')) ~ '^[0-9]{4}$' THEN trim(p_fiscal_year)::int ELSE NULL END AS target_yr
  ),
  caller AS (
    SELECT
      p.role,
      public.normalize_province_name(p.province) AS norm_province
    FROM public.app_user_profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'เปิด'
      AND (
        coalesce(p.can_manage_registry, false) = true
        OR (p.role = 'admin' AND coalesce(trim(p.central_group), '') = '')
        OR coalesce(p.central_group, '') LIKE '%กลุ่มงานสนับสนุนศูนย์%'
      )
    LIMIT 1
  ),
  all_active_centers AS MATERIALIZED (
    SELECT
      m.id,
      nullif(trim(m.center_code), '') AS center_code,
      nullif(trim(m.legacy_rowkey), '') AS legacy_rowkey,
      coalesce(nullif(trim(m.province), ''), 'ไม่ระบุ') AS province,
      CASE
        WHEN trim(coalesce(m.order_year, '')) ~ '^[0-9]{4}$' THEN trim(m.order_year)::int
        WHEN m.established_date IS NOT NULL THEN (EXTRACT(YEAR FROM m.established_date)::int + 543)
        ELSE NULL
      END AS est_year
    FROM public.mediation_centers m
    CROSS JOIN caller c
    WHERE (
        c.role = 'admin'
        OR public.normalize_province_name(m.province) = c.norm_province
      )
      AND (coalesce(trim(m.termination_order_no), '') = '' OR trim(m.termination_order_no) LIKE '-%')
      AND coalesce(m.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง', 'ยุติ')
      AND (coalesce(trim(p_province), '') = '' OR m.province = trim(p_province))
  ),
  raw_year_ass AS MATERIALIZED (
    SELECT
      a.id,
      a.center_id,
      nullif(trim(a.center_code), '') AS center_code,
      nullif(trim(a.legacy_center_key), '') AS legacy_center_key,
      coalesce(nullif(trim(a.province), ''), 'ไม่ระบุ') AS province,
      coalesce(nullif(trim(a.grade_tier), ''), 'ไม่ระบุ') AS grade_tier,
      a.created_at
    FROM public.mediation_center_assessments a
    CROSS JOIN caller c
    WHERE (
        c.role = 'admin'
        OR coalesce(trim(a.province), '') = ''
        OR public.normalize_province_name(a.province) = c.norm_province
      )
      AND a.assessment_type = 'annual'
      AND (coalesce(trim(p_fiscal_year), '') = '' OR a.fiscal_year = trim(p_fiscal_year))
      AND (coalesce(trim(p_province), '') = '' OR a.province = trim(p_province))
  ),
  yuti_cid AS (SELECT DISTINCT center_id FROM raw_year_ass WHERE grade_tier = 'ยุติ' AND center_id IS NOT NULL),
  yuti_code AS (SELECT DISTINCT center_code FROM raw_year_ass WHERE grade_tier = 'ยุติ' AND center_code IS NOT NULL),
  yuti_key AS (SELECT DISTINCT legacy_center_key FROM raw_year_ass WHERE grade_tier = 'ยุติ' AND legacy_center_key IS NOT NULL),
  filtered_ass AS MATERIALIZED (
    SELECT DISTINCT ON (coalesce(a.center_id::text, a.center_code, a.id::text))
      a.id,
      a.center_id,
      a.center_code,
      a.legacy_center_key,
      a.province,
      a.grade_tier
    FROM raw_year_ass a
    WHERE a.grade_tier <> 'ยุติ'
    ORDER BY coalesce(a.center_id::text, a.center_code, a.id::text), a.created_at DESC
  ),
  ass_by_cid AS (
    SELECT DISTINCT ON (center_id) center_id, grade_tier
    FROM filtered_ass
    WHERE center_id IS NOT NULL
  ),
  ass_by_code AS (
    SELECT DISTINCT ON (center_code) center_code, grade_tier
    FROM filtered_ass
    WHERE center_code IS NOT NULL
  ),
  ass_by_key AS (
    SELECT DISTINCT ON (legacy_center_key) legacy_center_key, grade_tier
    FROM filtered_ass
    WHERE legacy_center_key IS NOT NULL
  ),
  classified_centers AS MATERIALIZED (
    SELECT
      ac.id,
      ac.province,
      (pr.target_yr IS NOT NULL AND ac.est_year IS NOT NULL AND ac.est_year >= pr.target_yr) AS is_new_this_year,
      (y1.center_id IS NOT NULL OR y2.center_code IS NOT NULL OR y3.legacy_center_key IS NOT NULL) AS is_yuti_assessed,
      coalesce(c1.grade_tier, c2.grade_tier, c3.grade_tier) AS matched_grade
    FROM all_active_centers ac
    CROSS JOIN params pr
    LEFT JOIN yuti_cid y1 ON y1.center_id = ac.id
    LEFT JOIN yuti_code y2 ON y2.center_code = ac.center_code
    LEFT JOIN yuti_key y3 ON y3.legacy_center_key = ac.legacy_rowkey
    LEFT JOIN ass_by_cid c1 ON c1.center_id = ac.id
    LEFT JOIN ass_by_code c2 ON c2.center_code = ac.center_code
    LEFT JOIN ass_by_key c3 ON c3.legacy_center_key = ac.legacy_rowkey
  ),
  eligible_active AS (
    SELECT *
    FROM classified_centers
    WHERE NOT is_new_this_year
      AND (NOT is_yuti_assessed OR matched_grade IS NOT NULL)
  ),
  grade_agg AS (
    SELECT grade_tier, count(*)::int AS cnt
    FROM filtered_ass
    GROUP BY grade_tier
    ORDER BY cnt DESC
  ),
  prov_agg AS (
    SELECT
      ma.province,
      count(*)::int AS registered_count,
      count(ma.matched_grade)::int AS evaluated_count,
      (count(*) - count(ma.matched_grade))::int AS pending_count,
      count(*) FILTER (WHERE ma.matched_grade LIKE '%A%')::int AS grade_a,
      count(*) FILTER (WHERE ma.matched_grade LIKE '%B%')::int AS grade_b,
      count(*) FILTER (WHERE ma.matched_grade LIKE '%C%')::int AS grade_c,
      count(*) FILTER (WHERE ma.matched_grade LIKE '%D%')::int AS grade_d,
      count(*) FILTER (WHERE ma.matched_grade LIKE '%E%')::int AS grade_e,
      count(*) FILTER (
        WHERE ma.matched_grade IS NOT NULL
          AND ma.matched_grade NOT LIKE '%A%'
          AND ma.matched_grade NOT LIKE '%B%'
          AND ma.matched_grade NOT LIKE '%C%'
          AND ma.matched_grade NOT LIKE '%D%'
          AND ma.matched_grade NOT LIKE '%E%'
      )::int AS other_count
    FROM eligible_active ma
    GROUP BY ma.province
    ORDER BY ma.province ASC
  )
  SELECT jsonb_build_object(
    'registeredCenters', (SELECT count(*)::int FROM eligible_active),
    'evaluatedActiveCenters', (SELECT count(*)::int FROM eligible_active WHERE matched_grade IS NOT NULL),
    'pendingActiveCenters', (SELECT count(*)::int FROM eligible_active WHERE matched_grade IS NULL),
    'newCentersExcluded', (SELECT count(*)::int FROM classified_centers WHERE is_new_this_year),
    'yutiExcludedCenters', (SELECT count(*)::int FROM classified_centers WHERE NOT is_new_this_year AND is_yuti_assessed AND matched_grade IS NULL),
    'totalAssessmentRecords', (SELECT count(*)::int FROM filtered_ass),
    'passedCount', (
      SELECT count(*)::int FROM filtered_ass
      WHERE grade_tier ~ '(A|B|C|D)'
    ),
    'needsImprovementCount', (
      SELECT count(*)::int FROM filtered_ass
      WHERE grade_tier LIKE '%E%'
    ),
    'notReadyCount', (
      SELECT count(*)::int FROM filtered_ass
      WHERE grade_tier LIKE '%ไม่พร้อม%'
    ),
    'gradeBreakdown', coalesce((SELECT jsonb_agg(jsonb_build_object('grade', grade_tier, 'count', cnt)) FROM grade_agg), '[]'::jsonb),
    'provinceBreakdown', coalesce((SELECT jsonb_agg(row_to_json(prov_agg)) FROM prov_agg), '[]'::jsonb)
  );
$$;
GRANT EXECUTE ON FUNCTION public.get_annual_assessment_summary_rpc(TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_unevaluated_annual_centers_rpc(
  p_fiscal_year TEXT,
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
  WITH params AS (
    SELECT
      CASE WHEN trim(coalesce(p_fiscal_year, '')) ~ '^[0-9]{4}$' THEN trim(p_fiscal_year)::int ELSE NULL END AS target_yr
  ),
  caller AS (
    SELECT
      p.role,
      public.normalize_province_name(p.province) AS norm_province
    FROM public.app_user_profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'เปิด'
      AND (
        coalesce(p.can_manage_registry, false) = true
        OR (p.role = 'admin' AND coalesce(trim(p.central_group), '') = '')
        OR coalesce(p.central_group, '') LIKE '%กลุ่มงานสนับสนุนศูนย์%'
      )
    LIMIT 1
  ),
  evaluated_year AS MATERIALIZED (
    -- รวมทุกศูนย์ที่มีบันทึกผลประเมินปีนั้นแล้ว (รวมทั้งศูนย์ที่ลงผลว่า "ยุติ" เพื่อไม่ให้นับเป็นค้างประเมิน)
    SELECT
      a.center_id,
      nullif(trim(a.center_code), '') AS center_code,
      nullif(trim(a.legacy_center_key), '') AS legacy_center_key
    FROM public.mediation_center_assessments a
    WHERE a.assessment_type = 'annual'
      AND a.fiscal_year = trim(p_fiscal_year)
  ),
  ev_cid AS (SELECT DISTINCT center_id FROM evaluated_year WHERE center_id IS NOT NULL),
  ev_code AS (SELECT DISTINCT center_code FROM evaluated_year WHERE center_code IS NOT NULL),
  ev_key AS (SELECT DISTINCT legacy_center_key FROM evaluated_year WHERE legacy_center_key IS NOT NULL),
  missing_centers AS (
    SELECT
      m.id,
      m.center_code,
      m.name,
      m.province,
      m.district,
      m.subdistrict,
      m.phone,
      m.order_no,
      m.order_year
    FROM public.mediation_centers m
    CROSS JOIN caller c
    CROSS JOIN params pr
    LEFT JOIN ev_cid e1 ON e1.center_id = m.id
    LEFT JOIN ev_code e2 ON e2.center_code = nullif(trim(m.center_code), '')
    LEFT JOIN ev_key e3 ON e3.legacy_center_key = nullif(trim(m.legacy_rowkey), '')
    WHERE (
        c.role = 'admin'
        OR public.normalize_province_name(m.province) = c.norm_province
      )
      AND (coalesce(trim(m.termination_order_no), '') = '' OR trim(m.termination_order_no) LIKE '-%')
      AND coalesce(m.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง', 'ยุติ')
      -- ตัดรอบปีปฏิทิน: ศูนย์ที่ตั้งในปี >= target_yr ให้เริ่มประเมินประจำปีรอบถัดไป
      AND (
        pr.target_yr IS NULL
        OR (
          CASE
            WHEN trim(coalesce(m.order_year, '')) ~ '^[0-9]{4}$' THEN trim(m.order_year)::int
            WHEN m.established_date IS NOT NULL THEN (EXTRACT(YEAR FROM m.established_date)::int + 543)
            ELSE NULL
          END
        ) IS NULL
        OR (
          CASE
            WHEN trim(coalesce(m.order_year, '')) ~ '^[0-9]{4}$' THEN trim(m.order_year)::int
            WHEN m.established_date IS NOT NULL THEN (EXTRACT(YEAR FROM m.established_date)::int + 543)
            ELSE NULL
          END
        ) < pr.target_yr
      )
      AND (coalesce(trim(p_province), '') = '' OR m.province = trim(p_province))
      AND (
        coalesce(trim(p_search), '') = ''
        OR m.name ILIKE '%' || trim(p_search) || '%'
        OR m.center_code ILIKE '%' || trim(p_search) || '%'
        OR m.district ILIKE '%' || trim(p_search) || '%'
        OR m.subdistrict ILIKE '%' || trim(p_search) || '%'
      )
      AND e1.center_id IS NULL
      AND e2.center_code IS NULL
      AND e3.legacy_center_key IS NULL
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*)::int FROM missing_centers),
    'rows', coalesce(
      (
        SELECT jsonb_agg(row_to_json(t))
        FROM (
          SELECT *
          FROM missing_centers
          ORDER BY province ASC, center_code ASC
          LIMIT greatest(1, least(coalesce(p_limit, 20), 3500))
          OFFSET greatest(0, coalesce(p_offset, 0))
        ) t
      ),
      '[]'::jsonb
    )
  );
$$;
GRANT EXECUTE ON FUNCTION public.get_unevaluated_annual_centers_rpc(TEXT, TEXT, TEXT, INT, INT) TO authenticated;
