-- ==============================================================================
-- Migration: บังคับเกณฑ์ครบ 4 ข้อก่อนเข้าสถานะ "พร้อมขึ้นทะเบียน"
-- 1) ที่ตั้งครบ (จังหวัด/อำเภอ/ตำบล)
-- 2) โควตาคณะทำงาน 1..15 คน (ไม่นับที่ปรึกษา/ผู้หมดวาระ/ลบแล้ว)
-- 3) ครบองค์ประกอบ 5 ตำแหน่งหลัก
-- 4) มีผลประเมินตรวจตั้ง (assessment_type = 'establishment') ที่ผ่านเกณฑ์จริง
-- ==============================================================================

WITH non_reg_eval AS (
  SELECT
    m.id,
    m.status,
    (
      coalesce(trim(m.province), '') <> ''
      AND coalesce(trim(m.district), '') <> ''
      AND coalesce(trim(m.subdistrict), '') <> ''
    ) AS has_addr,
    (
      SELECT count(*)
      FROM public.mediation_center_committees c
      WHERE (c.center_id = m.id OR (coalesce(m.legacy_rowkey, '') <> '' AND c.legacy_center_key = m.legacy_rowkey))
        AND coalesce(c.term_status, 'active') NOT IN ('deleted', 'expired')
        AND c.committee_role NOT LIKE '%หมดวาระ%'
        AND c.committee_role NOT LIKE '%ที่ปรึกษา%'
    ) AS active_cnt,
    (
      EXISTS (
        SELECT 1 FROM public.mediation_center_committees c
        WHERE (c.center_id = m.id OR (coalesce(m.legacy_rowkey, '') <> '' AND c.legacy_center_key = m.legacy_rowkey))
          AND coalesce(c.term_status, 'active') NOT IN ('deleted', 'expired')
          AND c.committee_role NOT LIKE '%หมดวาระ%' AND c.committee_role NOT LIKE '%ที่ปรึกษา%'
          AND c.committee_role LIKE '%ประธาน%' AND c.committee_role NOT LIKE '%รองประธาน%'
      )
      AND EXISTS (
        SELECT 1 FROM public.mediation_center_committees c
        WHERE (c.center_id = m.id OR (coalesce(m.legacy_rowkey, '') <> '' AND c.legacy_center_key = m.legacy_rowkey))
          AND coalesce(c.term_status, 'active') NOT IN ('deleted', 'expired')
          AND c.committee_role NOT LIKE '%หมดวาระ%' AND c.committee_role NOT LIKE '%ที่ปรึกษา%'
          AND c.committee_role LIKE '%รองประธาน%'
      )
      AND EXISTS (
        SELECT 1 FROM public.mediation_center_committees c
        WHERE (c.center_id = m.id OR (coalesce(m.legacy_rowkey, '') <> '' AND c.legacy_center_key = m.legacy_rowkey))
          AND coalesce(c.term_status, 'active') NOT IN ('deleted', 'expired')
          AND c.committee_role NOT LIKE '%หมดวาระ%' AND c.committee_role NOT LIKE '%ที่ปรึกษา%'
          AND c.committee_role LIKE '%เหรัญญิก%'
      )
      AND EXISTS (
        SELECT 1 FROM public.mediation_center_committees c
        WHERE (c.center_id = m.id OR (coalesce(m.legacy_rowkey, '') <> '' AND c.legacy_center_key = m.legacy_rowkey))
          AND coalesce(c.term_status, 'active') NOT IN ('deleted', 'expired')
          AND c.committee_role NOT LIKE '%หมดวาระ%' AND c.committee_role NOT LIKE '%ที่ปรึกษา%'
          AND c.committee_role LIKE '%เลขานุการ%' AND c.committee_role NOT LIKE '%ผู้ช่วย%'
      )
      AND EXISTS (
        SELECT 1 FROM public.mediation_center_committees c
        WHERE (c.center_id = m.id OR (coalesce(m.legacy_rowkey, '') <> '' AND c.legacy_center_key = m.legacy_rowkey))
          AND coalesce(c.term_status, 'active') NOT IN ('deleted', 'expired')
          AND c.committee_role NOT LIKE '%หมดวาระ%' AND c.committee_role NOT LIKE '%ที่ปรึกษา%'
          AND c.committee_role NOT LIKE '%ประธาน%'
          AND c.committee_role NOT LIKE '%เหรัญญิก%'
          AND (c.committee_role NOT LIKE '%เลขานุการ%' OR c.committee_role LIKE '%ผู้ช่วย%')
      )
    ) AS has_5_roles,
    EXISTS (
      SELECT 1
      FROM public.mediation_center_assessments a
      WHERE (
        a.center_id = m.id
        OR (coalesce(m.legacy_rowkey, '') <> '' AND a.legacy_center_key = m.legacy_rowkey)
        OR (coalesce(m.center_code, '') <> '' AND a.center_code = m.center_code)
      )
      AND a.assessment_type = 'establishment'
    ) AS has_est_row,
    EXISTS (
      SELECT 1
      FROM public.mediation_center_assessments a
      WHERE (
        a.center_id = m.id
        OR (coalesce(m.legacy_rowkey, '') <> '' AND a.legacy_center_key = m.legacy_rowkey)
        OR (coalesce(m.center_code, '') <> '' AND a.center_code = m.center_code)
      )
      AND a.assessment_type = 'establishment'
      AND (
        coalesce((a.raw_data->>'weighted_total')::numeric, (a.raw_data->>'total_score')::numeric, -1) > 50
        OR (
          coalesce((a.raw_data->>'weighted_total'), '') = ''
          AND coalesce((a.raw_data->>'total_score'), '') = ''
          AND (coalesce(a.grade_tier, '') ~ '(A|B|C|D|ผ่าน)' OR coalesce(a.assessment_result, '') LIKE '%ผ่าน%')
        )
      )
    ) AS passed_est
  FROM public.mediation_centers m
  WHERE coalesce(trim(m.termination_order_no), '') = ''
    AND coalesce(m.status, '') IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง')
)
UPDATE public.mediation_centers m
SET
  has_qualification = (e.has_addr AND e.active_cnt > 0 AND e.active_cnt <= 15 AND e.has_5_roles),
  has_score = e.has_est_row,
  is_score_passed = e.passed_est,
  status = CASE
    WHEN (e.has_addr AND e.active_cnt > 0 AND e.active_cnt <= 15 AND e.has_5_roles AND e.passed_est) THEN 'พร้อมขึ้นทะเบียน'
    WHEN m.status IN ('พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง') THEN 'รอตรวจตั้ง'
    ELSE m.status
  END,
  updated_at = NOW()
FROM non_reg_eval e
WHERE m.id = e.id;
