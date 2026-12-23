-- ==============================================================================
-- Migration: Phase 5 Order Draft Batches ("ช็อปจัดชุดเสนอลงนาม")
--            and Registered Centers Order-Grouped View RPC
-- ==============================================================================

-- 1. ตารางกลางเก็บชุดเสนอลงนาม (ใช้ได้ทั้งชุดขึ้นทะเบียนศูนย์ และชุดคำสั่งแก้ไขคณะทำงาน)
CREATE TABLE IF NOT EXISTS public.mediation_order_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_type TEXT NOT NULL CHECK (batch_type IN ('establishment', 'amendment')),
  title TEXT NOT NULL,
  batch_status TEXT NOT NULL DEFAULT 'draft' CHECK (batch_status IN ('draft', 'submitted', 'signed', 'cancelled')),
  batch_no TEXT,
  batch_year TEXT,
  order_no TEXT,
  order_year TEXT,
  signed_date DATE,
  pdf_url TEXT,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_batches_type_status
  ON public.mediation_order_batches (batch_type, batch_status, created_at DESC);

ALTER TABLE public.mediation_order_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "order_batches_staff_all" ON public.mediation_order_batches;
CREATE POLICY "order_batches_staff_all"
  ON public.mediation_order_batches
  FOR ALL
  USING ((SELECT public.can_manage_master_registry()) = true)
  WITH CHECK ((SELECT public.can_manage_master_registry()) = true);

-- 2. ผูกศูนย์เข้ากับชุดร่าง (ศูนย์ 1 แห่งอยู่ได้เพียง 1 ชุดร่างต่อประเภท เพื่อป้องกันการหยิบซ้ำข้ามชุด)
ALTER TABLE public.mediation_centers
  ADD COLUMN IF NOT EXISTS draft_registration_batch_id UUID REFERENCES public.mediation_order_batches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS draft_amendment_batch_id UUID REFERENCES public.mediation_order_batches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_centers_draft_reg_batch
  ON public.mediation_centers (draft_registration_batch_id)
  WHERE draft_registration_batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_centers_draft_amend_batch
  ON public.mediation_centers (draft_amendment_batch_id)
  WHERE draft_amendment_batch_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_committees_center_id_order
  ON public.mediation_center_committees (center_id)
  WHERE coalesce(term_status, 'active') <> 'deleted' AND coalesce(trim(order_no), '') <> '';

-- 3. RPC จัดกลุ่มศูนย์ที่ขึ้นทะเบียนแล้วตามประกาศนายทะเบียน (ครั้งที่/ปี พ.ศ.) พร้อมดึงเลขคำสั่งแต่งตั้งคณะทำงานคู่กัน
CREATE OR REPLACE FUNCTION public.get_registered_order_groups_rpc(
  p_year TEXT DEFAULT '',
  p_province TEXT DEFAULT '',
  p_search TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH reg_centers AS (
    SELECT
      m.id,
      m.center_code,
      m.name,
      m.province,
      m.district,
      trim(m.order_no) AS announcement_no,
      trim(m.order_year) AS announcement_year,
      nullif(trim(concat_ws(' ', m.order_date_day, m.order_date_month, m.order_date_year)), '') AS signed_date_label,
      nullif(trim(m.order_pdf_url), '') AS pdf_url
    FROM public.mediation_centers m
    WHERE coalesce(trim(m.termination_order_no), '') = ''
      AND coalesce(m.status, '') NOT IN ('รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น', 'พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง', 'ยุติ')
      AND coalesce(trim(m.order_no), '') <> ''
      AND trim(m.order_no) NOT LIKE '-%'
      AND (coalesce(trim(p_province), '') = '' OR m.province = trim(p_province))
  ),
  avail_years AS (
    SELECT DISTINCT announcement_year AS yr
    FROM reg_centers
    WHERE coalesce(announcement_year, '') <> ''
    ORDER BY announcement_year DESC
  ),
  filtered_year AS (
    SELECT * FROM reg_centers
    WHERE (coalesce(trim(p_year), '') = '' OR announcement_year = trim(p_year))
  ),
  filtered_search AS (
    SELECT
      fy.*,
      (
        SELECT trim(cm.order_no)
        FROM public.mediation_center_committees cm
        WHERE cm.center_id = fy.id
          AND coalesce(cm.term_status, 'active') <> 'deleted'
          AND coalesce(trim(cm.order_no), '') <> ''
          AND trim(cm.order_no) NOT LIKE '-%'
        LIMIT 1
      ) AS cm_order_no,
      (
        SELECT trim(cm.order_year)
        FROM public.mediation_center_committees cm
        WHERE cm.center_id = fy.id
          AND coalesce(cm.term_status, 'active') <> 'deleted'
          AND coalesce(trim(cm.order_no), '') <> ''
          AND trim(cm.order_no) NOT LIKE '-%'
        LIMIT 1
      ) AS cm_order_year
    FROM filtered_year fy
  ),
  matched AS (
    SELECT * FROM filtered_search
    WHERE coalesce(trim(p_search), '') = ''
      OR announcement_no ILIKE '%' || trim(p_search) || '%'
      OR announcement_year ILIKE '%' || trim(p_search) || '%'
      OR (announcement_no || '/' || coalesce(announcement_year, '')) ILIKE '%' || trim(p_search) || '%'
      OR coalesce(cm_order_no, '') ILIKE '%' || trim(p_search) || '%'
      OR center_code ILIKE '%' || trim(p_search) || '%'
      OR name ILIKE '%' || trim(p_search) || '%'
      OR province ILIKE '%' || trim(p_search) || '%'
      OR district ILIKE '%' || trim(p_search) || '%'
  ),
  grouped AS (
    SELECT
      announcement_no,
      announcement_year,
      max(cm_order_no) AS committee_order_no,
      max(cm_order_year) AS committee_order_year,
      count(*)::int AS center_count,
      count(DISTINCT province)::int AS province_count,
      max(signed_date_label) AS signed_date_label,
      max(pdf_url) AS pdf_url
    FROM matched
    GROUP BY announcement_no, announcement_year
    ORDER BY
      announcement_year DESC NULLS LAST,
      NULLIF(regexp_replace(announcement_no, '\D', '', 'g'), '')::int DESC NULLS LAST,
      announcement_no DESC
  )
  SELECT jsonb_build_object(
    'years', coalesce((SELECT jsonb_agg(yr) FROM avail_years), '[]'::jsonb),
    'groups', coalesce((SELECT jsonb_agg(row_to_json(grouped)) FROM grouped), '[]'::jsonb)
  );
$$;

GRANT EXECUTE ON FUNCTION public.get_registered_order_groups_rpc(TEXT, TEXT, TEXT) TO authenticated;
