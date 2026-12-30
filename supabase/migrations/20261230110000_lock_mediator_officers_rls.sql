-- ปิดช่องโหว่ PDPA: ลบ Policy สาธารณะทั้งหมดบนตาราง mediator_officers (มีเลขบัตรประชาชนและเบอร์โทรผู้ไกล่เกลี่ย)
-- ระบบอ่านตารางนี้ผ่าน Server API (/api/staff-centers/check-mediator) ด้วย Service Role และจำกัดเฉพาะเจ้าหน้าที่เท่านั้น
DO $$
BEGIN
  IF to_regclass('public.mediator_officers') IS NOT NULL THEN
    ALTER TABLE public.mediator_officers ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Allow public select of mediator officers" ON public.mediator_officers;
    DROP POLICY IF EXISTS "Allow public insert of mediator officers" ON public.mediator_officers;
    DROP POLICY IF EXISTS "Allow public update of mediator officers" ON public.mediator_officers;
    DROP POLICY IF EXISTS "Allow staff read mediator officers" ON public.mediator_officers;

    CREATE POLICY "Allow staff read mediator officers"
      ON public.mediator_officers
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.app_user_profiles p
          WHERE p.id = auth.uid()
            AND p.role IN ('admin', 'subadmin')
            AND COALESCE(p.status, 'เปิด') <> 'ปิด'
        )
      );
  END IF;
END $$;
