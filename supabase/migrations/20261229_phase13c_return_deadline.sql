-- เพิ่มคอลัมน์กำหนดวันส่งแก้ไขรายศูนย์ สำหรับกรณีแอดมินตีกลับใบสมัคร อกตบ.
ALTER TABLE public.mediation_self_assessments
  ADD COLUMN IF NOT EXISTS return_deadline DATE,
  ADD COLUMN IF NOT EXISTS returned_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS returned_by UUID REFERENCES public.app_user_profiles(id) ON DELETE SET NULL;
