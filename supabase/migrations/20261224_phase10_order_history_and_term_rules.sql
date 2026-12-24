-- Phase 10: รองรับประวัติคำสั่งต่อวาระและแก้ไขย้อนหลัง (ตัดวงจร #REF!) และประวัติคำสั่งรายบุคคลจริงในระบบ UMD
-- 1) เพิ่มคอลัมน์ source, round_no, member_snapshot บน mediation_center_orders
-- 2) สร้าง Unique Index สำหรับ Upsert คำสั่งแบบไม่ซ้ำ (center_id, order_type, order_no, order_year)
-- 3) เพิ่มคอลัมน์ order_history (JSONB) บน mediation_center_committees สำหรับเก็บประวัติการแต่งตั้ง/แก้ไข/ต่อวาระ/พ้นวาระรายบุคคลจริงต่อจากนี้

ALTER TABLE public.mediation_center_orders
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'web',
  ADD COLUMN IF NOT EXISTS round_no INT,
  ADD COLUMN IF NOT EXISTS member_snapshot JSONB;

-- ล้างแถวซ้ำถ้ามีก่อนสร้าง Unique Index (ปลอดภัยสำหรับการรันซ้ำบน Training/Production)
DELETE FROM public.mediation_center_orders a
USING public.mediation_center_orders b
WHERE a.ctid < b.ctid
  AND a.center_id = b.center_id
  AND a.order_type = b.order_type
  AND a.order_no = b.order_no
  AND a.order_year = b.order_year;

CREATE UNIQUE INDEX IF NOT EXISTS uq_mediation_center_orders_identity
  ON public.mediation_center_orders (center_id, order_type, order_no, order_year);

CREATE INDEX IF NOT EXISTS idx_mediation_center_orders_center_timeline
  ON public.mediation_center_orders (center_id, signed_date DESC NULLS LAST, effective_start_date DESC NULLS LAST);

ALTER TABLE public.mediation_center_committees
  ADD COLUMN IF NOT EXISTS order_history JSONB NOT NULL DEFAULT '[]'::jsonb;
