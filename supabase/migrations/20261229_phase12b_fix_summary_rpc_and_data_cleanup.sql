-- ==============================================================================
-- Migration: Phase 12b - Fix get_staff_centers_summary_rpc(),
--            Allocate All Unregistered Centers by Exact 2-Step Rules,
--            Stage Remaining -44 Pending Terminations,
--            and Fix Abnormal Future-Year Dates in dispute_ems_reports
-- ==============================================================================

-- 1. จัดคิวยุบเลิกให้ศูนย์ที่ยังเปิดดำเนินการแต่มีเลขคำสั่งยุติติดลบ (-44 / -55) ครบทุกศูนย์
UPDATE public.mediation_centers
SET
  has_pending_termination = true,
  updated_at = now()
WHERE coalesce(status, '') <> 'ยุติ'
  AND trim(coalesce(termination_order_no, '')) LIKE '-%'
  AND coalesce(has_pending_termination, false) = false;

-- 2. จัดสรรศูนย์ที่ยังไม่ขึ้นทะเบียนทุกแห่งตามเงื่อนไขจริง 2 ด่าน (ไม่มีศูนย์หล่นหายระหว่างแท็บ)
--    ด่าน 1: คณะทำงานที่ยังดำรงตำแหน่ง (ไม่นับที่ปรึกษา) 5–15 คน และครบทั้ง 5 ตำแหน่ง
--    ด่าน 2: มีผลประเมินตรวจตั้ง (establishment) ผ่านเกณฑ์ pass_threshold (ค่าเริ่มต้น 50.00)
WITH cfg AS (
  SELECT
    coalesce((SELECT pass_threshold FROM public.mediation_registry_settings LIMIT 1), 50.00)::numeric AS pass_th,
    coalesce((SELECT committee_quota FROM public.mediation_registry_settings LIMIT 1), 15)::int AS max_quota
),
active_cm AS (
  SELECT
    center_id,
    count(*) FILTER (WHERE coalesce(committee_role, '') NOT LIKE '%ที่ปรึกษา%')::int AS non_adv_cnt,
    bool_or(committee_role LIKE '%ประธาน%' AND committee_role NOT LIKE '%รองประธาน%') AS has_pres,
    bool_or(committee_role LIKE '%รองประธาน%') AS has_vp,
    bool_or(committee_role LIKE '%เหรัญญิก%') AS has_treas,
    bool_or(committee_role LIKE '%เลขานุการ%') AS has_sec,
    bool_or(
      committee_role = 'คณะทำงาน'
      OR (
        committee_role LIKE '%คณะทำงาน%'
        AND committee_role NOT LIKE '%ประธาน%'
        AND committee_role NOT LIKE '%เหรัญญิก%'
        AND committee_role NOT LIKE '%เลขานุการ%'
        AND committee_role NOT LIKE '%ที่ปรึกษา%'
      )
    ) AS has_member
  FROM public.mediation_center_committees
  WHERE coalesce(term_status, 'active') NOT IN ('expired', 'deleted')
    AND coalesce(committee_role, '') NOT LIKE '%หมดวาระ%'
  GROUP BY center_id
),
est_ass AS (
  SELECT DISTINCT ON (center_id)
    center_id,
    coalesce((raw_data->>'total_score')::numeric, 0) AS est_score
  FROM public.mediation_center_assessments
  WHERE assessment_type = 'establishment'
  ORDER BY center_id, updated_at DESC
),
evaluated AS (
  SELECT
    m.id,
    m.status AS old_status,
    m.committee_verified_at,
    (
      coalesce(cm.non_adv_cnt, 0) >= 5
      AND coalesce(cm.non_adv_cnt, 0) <= cfg.max_quota
      AND coalesce(cm.has_pres, false)
      AND coalesce(cm.has_vp, false)
      AND coalesce(cm.has_treas, false)
      AND coalesce(cm.has_sec, false)
      AND coalesce(cm.has_member, false)
    ) AS roles5_ok,
    (e.center_id IS NOT NULL AND e.est_score >= cfg.pass_th) AS est_passed
  FROM public.mediation_centers m
  CROSS JOIN cfg
  LEFT JOIN active_cm cm ON cm.center_id = m.id
  LEFT JOIN est_ass e ON e.center_id = m.id
  WHERE coalesce(m.status, '') NOT IN ('ขึ้นทะเบียนแล้ว', 'ยุติ')
    AND (coalesce(trim(m.termination_order_no), '') = '' OR trim(m.termination_order_no) LIKE '-%')
)
UPDATE public.mediation_centers m
SET
  status = CASE
    WHEN ev.roles5_ok AND ev.est_passed THEN 'พร้อมขึ้นทะเบียน'
    WHEN ev.roles5_ok AND NOT ev.est_passed THEN 'รอตรวจตั้ง'
    ELSE CASE WHEN ev.old_status IN ('ขาดคำขอ', 'ไม่พร้อมขึ้น') THEN ev.old_status ELSE 'รอตรวจตั้ง' END
  END,
  has_qualification = ev.roles5_ok,
  is_score_passed = ev.est_passed,
  committee_verified_at = CASE
    WHEN ev.roles5_ok THEN coalesce(ev.committee_verified_at, now())
    ELSE NULL
  END,
  updated_at = now()
FROM evaluated ev
WHERE m.id = ev.id;

-- 3. แก้ไขวันที่ปีผิดปกติ (> 2030 เช่น พิมพ์ พ.ศ. 69 เป็น ค.ศ. 2069 หรือ 2033) ใน dispute_ems_reports
UPDATE public.dispute_ems_reports
SET start_date_mediation = (start_date_mediation - INTERVAL '43 years')
WHERE extract(year FROM start_date_mediation) = 2069;

UPDATE public.dispute_ems_reports
SET end_date_mediation = (end_date_mediation - INTERVAL '43 years')
WHERE extract(year FROM end_date_mediation) = 2069;

UPDATE public.dispute_ems_reports
SET start_date_mediation = end_date_mediation
WHERE extract(year FROM start_date_mediation) = 2033
  AND end_date_mediation IS NOT NULL
  AND extract(year FROM end_date_mediation) BETWEEN 2020 AND 2030;

-- 4. อัปเดต get_staff_centers_summary_rpc() ให้แยกศูนย์เปิดดำเนินการ (2,491) ยุติจริง (282) และคิวทั้ง 4 ประเภทอย่างถูกต้อง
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
      WHERE (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น')
    ),
    'pendingStep1Centers', (
      SELECT count(*) FROM public.mediation_centers
      WHERE (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น')
        AND NOT (coalesce(has_qualification, false) = true AND committee_verified_at IS NOT NULL)
    ),
    'pendingStep2Centers', (
      SELECT count(*) FROM public.mediation_centers
      WHERE (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น')
        AND coalesce(has_qualification, false) = true
        AND committee_verified_at IS NOT NULL
    ),
    'readyCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') IN ('พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง')
        AND coalesce(has_qualification, false) = true
        AND coalesce(is_score_passed, false) = true
        AND committee_verified_at IS NOT NULL
    ),
    'activeCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') <> 'ยุติ'
        AND coalesce(status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง')
    ),
    'pendingAmendmentCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') <> 'ยุติ'
        AND has_pending_amendment = true
    ),
    'pendingExtensionCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') <> 'ยุติ'
        AND has_pending_extension = true
    ),
    'pendingTerminationCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE (coalesce(trim(termination_order_no), '') = '' OR trim(termination_order_no) LIKE '-%')
        AND coalesce(status, '') <> 'ยุติ'
        AND has_pending_termination = true
    ),
    'terminatedCenters', (
      SELECT count(*) FROM public.mediation_centers
      WHERE (coalesce(trim(termination_order_no), '') <> '' AND trim(termination_order_no) NOT LIKE '-%')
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
