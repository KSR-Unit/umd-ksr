-- ==============================================================================
-- Migration: Phase 3B Center Orders Registry (คำสั่งจัดตั้ง แก้ไข ต่อวาระ ยุติศูนย์)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.mediation_center_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  center_id UUID NOT NULL REFERENCES public.mediation_centers(id) ON DELETE CASCADE,
  center_code TEXT,
  province TEXT,
  order_type TEXT NOT NULL CHECK (order_type IN ('establishment', 'amendment', 'extension', 'termination', 'reactivation')),
  order_no TEXT NOT NULL,
  order_year TEXT NOT NULL,
  signed_date DATE,
  effective_start_date DATE,
  effective_end_date DATE,
  reason TEXT,
  summary TEXT,
  pdf_url TEXT,
  affected_count INT DEFAULT 0,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_center_orders_center_created
  ON public.mediation_center_orders (center_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_center_orders_type
  ON public.mediation_center_orders (order_type);

ALTER TABLE public.mediation_center_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "center_orders_staff_all" ON public.mediation_center_orders;
CREATE POLICY "center_orders_staff_all"
  ON public.mediation_center_orders
  FOR ALL
  USING (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR coalesce(trim(province), '') = ''
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  )
  WITH CHECK (
    (SELECT public.can_manage_master_registry()) = true
    AND (
      (SELECT public.get_my_role()) = 'admin'
      OR coalesce(trim(province), '') = ''
      OR public.normalize_province_name(province) = (SELECT public.get_my_norm_province())
    )
  );
