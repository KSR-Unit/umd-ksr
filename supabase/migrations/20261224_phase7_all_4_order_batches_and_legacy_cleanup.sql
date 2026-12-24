-- Phase 7: รองรับคิวจัดชุดคำสั่งครบทั้ง 4 ประเภท (ตั้งศูนย์ / แก้ไข / ต่อวาระ / ยุบเลิก)
-- + แปลความหมายเลขคำสั่งติดลบจาก Google Sheets เดิมเข้าคิวงานเว็บอัตโนมัติ
-- + แก้บั๊ก 6 ศูนย์ที่ termination_order_no ติดลบ (-55) ไม่ให้ถูกนับเป็นศูนย์ยุติแล้ว
-- + ปรับสถานะคณะทำงานของศูนย์ที่ยุติจริง (1,803 รายชื่อ) เป็น expired และล้างค่าสูตรเสีย (#REF! / COMPUTED_VALUE)

-- 1. ขยายชนิดชุดเสนอลงนาม (mediation_order_batches) ให้รองรับ extension และ termination
ALTER TABLE public.mediation_order_batches
  DROP CONSTRAINT IF EXISTS mediation_order_batches_batch_type_check;

ALTER TABLE public.mediation_order_batches
  ADD CONSTRAINT mediation_order_batches_batch_type_check
  CHECK (batch_type IN ('establishment', 'amendment', 'extension', 'termination'));

-- 2. เพิ่มคอลัมน์คิวรอคำสั่งต่อวาระและคิวรอคำสั่งยุติบน mediation_centers
ALTER TABLE public.mediation_centers
  ADD COLUMN IF NOT EXISTS has_pending_extension BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pending_extension_data JSONB,
  ADD COLUMN IF NOT EXISTS draft_extension_batch_id UUID REFERENCES public.mediation_order_batches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS has_pending_termination BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pending_termination_data JSONB,
  ADD COLUMN IF NOT EXISTS draft_termination_batch_id UUID REFERENCES public.mediation_order_batches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_centers_pending_extension
  ON public.mediation_centers (province, center_code)
  WHERE has_pending_extension = true;

CREATE INDEX IF NOT EXISTS idx_centers_pending_termination
  ON public.mediation_centers (province, center_code)
  WHERE has_pending_termination = true;

CREATE INDEX IF NOT EXISTS idx_centers_draft_ext_batch
  ON public.mediation_centers (draft_extension_batch_id)
  WHERE draft_extension_batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_centers_draft_term_batch
  ON public.mediation_centers (draft_termination_batch_id)
  WHERE draft_termination_batch_id IS NOT NULL;

-- 3. แปลงเลข termination_order_no ติดลบจากชีทเดิม (เช่น -55) -> ย้ายเข้าคิวรอคำสั่งยุติ (has_pending_termination)
--    และล้าง termination_order_no ติดลบออก เพื่อให้ศูนย์เหล่านี้กลับไปอยู่สถานะเปิดดำเนินการจนกว่าจะลงนามคำสั่งยุติจริง
UPDATE public.mediation_centers
SET
  has_pending_termination = true,
  pending_termination_data = COALESCE(
    pending_termination_data,
    jsonb_build_object(
      'reason', 'นำเข้าจากคิวรอคำสั่งยุติในชีทเดิม (' || trim(termination_order_no) || ')',
      'legacy_queue_code', trim(termination_order_no),
      'disable_accounts', true,
      'expire_committees', true,
      'staged_at', NOW()
    )
  ),
  termination_order_no = NULL,
  termination_order_year = NULL,
  updated_at = NOW()
WHERE trim(COALESCE(termination_order_no, '')) LIKE '-%';

-- 4. แปลงเลข amendment_order_no ติดลบจากชีทเดิม (คอลัมน์ AJ เช่น -24) -> เปิดคิว has_pending_amendment บนศูนย์
UPDATE public.mediation_centers mc
SET
  has_pending_amendment = true,
  pending_amendment_data = COALESCE(
    mc.pending_amendment_data,
    jsonb_build_object(
      'reason', 'นำเข้าจากคิวรอคำสั่งแก้ไขในชีทเดิม (' || sub.queue_code || ')',
      'legacy_queue_code', sub.queue_code,
      'staged_at', NOW(),
      'changes', '[]'::jsonb,
      'new_members', '[]'::jsonb
    )
  ),
  updated_at = NOW()
FROM (
  SELECT DISTINCT ON (center_id)
    center_id,
    trim(amendment_order_no) AS queue_code
  FROM public.mediation_center_committees
  WHERE center_id IS NOT NULL
    AND trim(COALESCE(amendment_order_no, '')) LIKE '-%'
    AND COALESCE(term_status, 'active') <> 'deleted'
) sub
WHERE mc.id = sub.center_id
  AND COALESCE(mc.status, '') <> 'ยุติ'
  AND COALESCE(trim(mc.termination_order_no), '') = ''
  AND mc.has_pending_amendment = false;

-- 5. แปลงเลข extension_order_no ติดลบจากชีทเดิม (คอลัมน์ AH) -> เปิดคิว has_pending_extension บนศูนย์
UPDATE public.mediation_centers mc
SET
  has_pending_extension = true,
  pending_extension_data = COALESCE(
    mc.pending_extension_data,
    jsonb_build_object(
      'reason', 'นำเข้าจากคิวรอคำสั่งต่อวาระในชีทเดิม (' || sub.queue_code || ')',
      'legacy_queue_code', sub.queue_code,
      'staged_at', NOW()
    )
  ),
  updated_at = NOW()
FROM (
  SELECT DISTINCT ON (center_id)
    center_id,
    trim(extension_order_no) AS queue_code
  FROM public.mediation_center_committees
  WHERE center_id IS NOT NULL
    AND trim(COALESCE(extension_order_no, '')) LIKE '-%'
    AND COALESCE(term_status, 'active') <> 'deleted'
) sub
WHERE mc.id = sub.center_id
  AND COALESCE(mc.status, '') <> 'ยุติ'
  AND COALESCE(trim(mc.termination_order_no), '') = ''
  AND mc.has_pending_extension = false;

-- 6. ปรับสถานะคณะทำงานของศูนย์ที่ยุติจริงแล้วให้เป็น expired (ไม่ให้ปนในคิวรอต่อวาระ)
UPDATE public.mediation_center_committees cc
SET
  term_status = 'expired',
  updated_at = NOW()
FROM public.mediation_centers mc
WHERE cc.center_id = mc.id
  AND COALESCE(cc.term_status, 'active') NOT IN ('expired', 'deleted')
  AND (
    COALESCE(mc.status, '') = 'ยุติ'
    OR (
      COALESCE(trim(mc.termination_order_no), '') <> ''
      AND trim(mc.termination_order_no) NOT LIKE '-%'
    )
  );

-- 7. ล้างค่าสูตรเสียจาก Google Sheets เดิม (#REF!, #N/A, #VALUE!, COMPUTED_VALUE)
UPDATE public.mediation_center_committees
SET
  order_no = CASE WHEN trim(COALESCE(order_no, '')) LIKE '#%' OR trim(COALESCE(order_no, '')) = 'COMPUTED_VALUE' THEN NULL ELSE order_no END,
  order_year = CASE WHEN trim(COALESCE(order_year, '')) LIKE '#%' OR trim(COALESCE(order_year, '')) = 'COMPUTED_VALUE' THEN NULL ELSE order_year END,
  extension_order_no = CASE WHEN trim(COALESCE(extension_order_no, '')) LIKE '#%' OR trim(COALESCE(extension_order_no, '')) = 'COMPUTED_VALUE' THEN NULL ELSE extension_order_no END,
  extension_order_year = CASE WHEN trim(COALESCE(extension_order_year, '')) LIKE '#%' OR trim(COALESCE(extension_order_year, '')) = 'COMPUTED_VALUE' THEN NULL ELSE extension_order_year END,
  amendment_order_no = CASE WHEN trim(COALESCE(amendment_order_no, '')) LIKE '#%' OR trim(COALESCE(amendment_order_no, '')) = 'COMPUTED_VALUE' THEN NULL ELSE amendment_order_no END,
  amendment_order_year = CASE WHEN trim(COALESCE(amendment_order_year, '')) LIKE '#%' OR trim(COALESCE(amendment_order_year, '')) = 'COMPUTED_VALUE' THEN NULL ELSE amendment_order_year END,
  updated_at = NOW()
WHERE trim(COALESCE(order_no, '')) LIKE '#%' OR trim(COALESCE(order_no, '')) = 'COMPUTED_VALUE'
   OR trim(COALESCE(order_year, '')) LIKE '#%' OR trim(COALESCE(order_year, '')) = 'COMPUTED_VALUE'
   OR trim(COALESCE(extension_order_no, '')) LIKE '#%' OR trim(COALESCE(extension_order_no, '')) = 'COMPUTED_VALUE'
   OR trim(COALESCE(extension_order_year, '')) LIKE '#%' OR trim(COALESCE(extension_order_year, '')) = 'COMPUTED_VALUE'
   OR trim(COALESCE(amendment_order_no, '')) LIKE '#%' OR trim(COALESCE(amendment_order_no, '')) = 'COMPUTED_VALUE'
   OR trim(COALESCE(amendment_order_year, '')) LIKE '#%' OR trim(COALESCE(amendment_order_year, '')) = 'COMPUTED_VALUE';

-- 8. อัปเดต get_staff_centers_summary_rpc() รองรับคิวทั้ง 4 ประเภทและแยกเลขยุติติดลบออก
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
