-- ==============================================================================
-- Migration: Phase 4 Batch Registration (Announcement + Order), Batch Committee
-- Amendment Queue, Annual Assessment Summary RPC, and Registrar Signer Settings
-- ==============================================================================

-- 1. เพิ่มคอลัมน์ใน mediation_centers รองรับชุดประกาศ/คำสั่ง เลขเจ้าของเรื่อง ยืนยันตรวจคณะทำงาน และคิวรอคำสั่งแก้ไข
ALTER TABLE public.mediation_centers
  ADD COLUMN IF NOT EXISTS registration_batch_no TEXT,
  ADD COLUMN IF NOT EXISTS owner_ref_code TEXT,
  ADD COLUMN IF NOT EXISTS committee_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS has_pending_amendment BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pending_amendment_data JSONB;

CREATE INDEX IF NOT EXISTS idx_mediation_centers_pending_amendment
  ON public.mediation_centers (has_pending_amendment)
  WHERE has_pending_amendment = true;

-- ฟังก์ชันสร้างเลขประจำของเจ้าของเรื่อง ยธ 0403 (...) จากรหัสศูนย์อัตโนมัติ
CREATE OR REPLACE FUNCTION public.derive_center_owner_ref_code(p_center_code TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN coalesce(trim(p_center_code), '') = '' THEN NULL
    ELSE 'ยธ 0403 (' || trim(regexp_replace(trim(p_center_code), '^ศกช\.?\s*', '')) || ')'
  END;
$$;

CREATE OR REPLACE FUNCTION public.trg_fill_center_owner_ref_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF coalesce(trim(NEW.owner_ref_code), '') = '' AND coalesce(trim(NEW.center_code), '') <> '' THEN
    NEW.owner_ref_code := public.derive_center_owner_ref_code(NEW.center_code);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_owner_ref_code ON public.mediation_centers;
CREATE TRIGGER trg_auto_owner_ref_code
  BEFORE INSERT OR UPDATE OF center_code, owner_ref_code ON public.mediation_centers
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fill_center_owner_ref_code();

-- Backfill เลขประจำของเจ้าของเรื่อง และยืนยันสถานะตรวจคณะทำงานสำหรับศูนย์ที่ผ่านเข้าคิวพร้อมขึ้นทะเบียนหรือขึ้นทะเบียนแล้วเดิม
UPDATE public.mediation_centers
SET owner_ref_code = public.derive_center_owner_ref_code(center_code)
WHERE coalesce(trim(owner_ref_code), '') = ''
  AND coalesce(trim(center_code), '') <> '';

UPDATE public.mediation_centers
SET committee_verified_at = coalesce(committee_verified_at, updated_at, NOW())
WHERE committee_verified_at IS NULL
  AND (
    coalesce(status, '') IN ('พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง')
    OR (
      coalesce(trim(termination_order_no), '') = ''
      AND coalesce(status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'ยุติ')
    )
  );

UPDATE public.mediation_center_committees cm
SET is_verified = true
FROM public.mediation_centers m
WHERE (cm.center_id = m.id OR (coalesce(m.legacy_rowkey, '') <> '' AND cm.legacy_center_key = m.legacy_rowkey))
  AND coalesce(cm.term_status, 'active') NOT IN ('deleted', 'expired')
  AND coalesce(cm.is_verified, false) = false
  AND m.committee_verified_at IS NOT NULL;

-- 2. เพิ่มคอลัมน์ batch_no (ครั้งที่ประกาศ/คำสั่ง) ใน mediation_center_orders
ALTER TABLE public.mediation_center_orders
  ADD COLUMN IF NOT EXISTS batch_no TEXT;

-- 3. เพิ่มการตั้งค่าผู้ลงนาม (นายทะเบียน) และอายุวาระคณะทำงานมาตรฐาน (3 ปี) ใน mediation_registry_settings
ALTER TABLE public.mediation_registry_settings
  ADD COLUMN IF NOT EXISTS registrar_name TEXT NOT NULL DEFAULT 'นางสาวนันทรัศมิ์ เทพดลไชย',
  ADD COLUMN IF NOT EXISTS registrar_position_1 TEXT NOT NULL DEFAULT 'รองปลัดกระทรวงยุติธรรม',
  ADD COLUMN IF NOT EXISTS registrar_position_2 TEXT NOT NULL DEFAULT 'รักษาราชการแทนอธิบดีกรมคุ้มครองสิทธิและเสรีภาพ',
  ADD COLUMN IF NOT EXISTS default_term_years INT NOT NULL DEFAULT 3;

-- 4. อัปเดต RPC สรุปยอดทะเบียนศูนย์ให้แยกขั้นที่ 1 / ขั้นที่ 2 และคิวรอคำสั่งแก้ไขคณะทำงาน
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
    'pendingStep1Centers', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(trim(termination_order_no), '') = ''
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น')
        AND NOT (coalesce(has_qualification, false) = true AND committee_verified_at IS NOT NULL)
    ),
    'pendingStep2Centers', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(trim(termination_order_no), '') = ''
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น')
        AND coalesce(has_qualification, false) = true
        AND committee_verified_at IS NOT NULL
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
    'pendingAmendmentCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE coalesce(trim(termination_order_no), '') = ''
        AND coalesce(status, '') <> 'ยุติ'
        AND has_pending_amendment = true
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

-- 5. สร้าง RPC สรุปภาพรวมผลการประเมินประจำปี (ตามปีงบประมาณและจังหวัด) เพื่อประหยัด Egress
CREATE OR REPLACE FUNCTION public.get_annual_assessment_summary_rpc(
  p_fiscal_year TEXT DEFAULT '',
  p_province TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH active_centers AS (
    SELECT
      m.id,
      m.center_code,
      m.legacy_rowkey,
      coalesce(nullif(trim(m.province), ''), 'ไม่ระบุ') AS province
    FROM public.mediation_centers m
    WHERE coalesce(trim(m.termination_order_no), '') = ''
      AND coalesce(m.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง', 'ยุติ')
      AND (coalesce(trim(p_province), '') = '' OR m.province = trim(p_province))
  ),
  filtered_ass AS (
    SELECT DISTINCT ON (coalesce(a.center_id::text, nullif(trim(a.center_code), ''), a.id::text))
      a.id,
      a.center_id,
      a.center_code,
      a.legacy_center_key,
      coalesce(nullif(trim(a.province), ''), 'ไม่ระบุ') AS province,
      coalesce(nullif(trim(a.grade_tier), ''), 'ไม่ระบุ') AS grade_tier
    FROM public.mediation_center_assessments a
    WHERE a.assessment_type = 'annual'
      AND (coalesce(trim(p_fiscal_year), '') = '' OR a.fiscal_year = trim(p_fiscal_year))
      AND (coalesce(trim(p_province), '') = '' OR a.province = trim(p_province))
      AND coalesce(trim(a.grade_tier), '') <> 'ยุติ'
    ORDER BY coalesce(a.center_id::text, nullif(trim(a.center_code), ''), a.id::text), a.created_at DESC
  ),
  matched_active AS (
    SELECT
      ac.id,
      ac.province,
      (
        SELECT fa.grade_tier
        FROM filtered_ass fa
        WHERE fa.center_id = ac.id
           OR (coalesce(ac.center_code, '') <> '' AND fa.center_code = ac.center_code)
           OR (coalesce(ac.legacy_rowkey, '') <> '' AND fa.legacy_center_key = ac.legacy_rowkey)
        LIMIT 1
      ) AS matched_grade
    FROM active_centers ac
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
    FROM matched_active ma
    GROUP BY ma.province
    ORDER BY ma.province ASC
  )
  SELECT jsonb_build_object(
    'registeredCenters', (SELECT count(*)::int FROM matched_active),
    'evaluatedActiveCenters', (SELECT count(*)::int FROM matched_active WHERE matched_grade IS NOT NULL),
    'pendingActiveCenters', (SELECT count(*)::int FROM matched_active WHERE matched_grade IS NULL),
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

-- 6. สร้าง RPC ดึงรายชื่อศูนย์ที่ขึ้นทะเบียนแล้วแต่ยังไม่มีผลประเมินประจำปีในปีงบประมาณที่เลือก (พร้อมตัวกรองและแบ่งหน้า)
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
SECURITY INVOKER
SET search_path = public
AS $$
  WITH missing_centers AS (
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
    WHERE coalesce(trim(m.termination_order_no), '') = ''
      AND coalesce(m.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง', 'ยุติ')
      AND (coalesce(trim(p_province), '') = '' OR m.province = trim(p_province))
      AND (
        coalesce(trim(p_search), '') = ''
        OR m.name ILIKE '%' || trim(p_search) || '%'
        OR m.center_code ILIKE '%' || trim(p_search) || '%'
        OR m.district ILIKE '%' || trim(p_search) || '%'
        OR m.subdistrict ILIKE '%' || trim(p_search) || '%'
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.mediation_center_assessments a
        WHERE a.assessment_type = 'annual'
          AND a.fiscal_year = trim(p_fiscal_year)
          AND (
            a.center_id = m.id
            OR (coalesce(m.center_code, '') <> '' AND a.center_code = m.center_code)
            OR (coalesce(m.legacy_rowkey, '') <> '' AND a.legacy_center_key = m.legacy_rowkey)
          )
      )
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
