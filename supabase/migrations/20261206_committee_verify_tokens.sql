-- เพิ่มคอลัมน์สำหรับลิงก์ยืนยันข้อมูลคณะทำงานแบบใช้ครั้งเดียว (One-time Link)
ALTER TABLE public.mediation_center_committees
  ADD COLUMN IF NOT EXISTS verify_token TEXT,
  ADD COLUMN IF NOT EXISTS verify_token_used_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_mediation_center_committees_verify_token
  ON public.mediation_center_committees(verify_token);
