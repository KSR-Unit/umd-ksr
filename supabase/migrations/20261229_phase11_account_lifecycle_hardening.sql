-- ==============================================================================
-- Migration: Phase 11 - Account Lifecycle Hardening, RLS Status Guard,
--            Shared-Account Detachment on President Removal/Demotion,
--            Personal Account Re-activation on Re-appointment, and Legacy -24 Queue
-- ==============================================================================

-- 1. อุดช่องโหว่ RLS ระดับฐานข้อมูล: can_access_center()
--    บังคับให้บัญชีผู้เรียกใช้งานต้องมี status = 'เปิด' ก่อนเสมอ
--    (แม้ผู้ใช้ที่เพิ่งพ้นวาระหรือศูนย์ที่เพิ่งยุติจะยังเปิดหน้าจอค้างไว้โดยไม่รีเฟรช ก็จะไม่สามารถอ่าน/บันทึกข้อมูลรายงานได้)
CREATE OR REPLACE FUNCTION public.can_access_center(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT id, role, status, province, center_code, legacy_center_key
    FROM public.app_user_profiles
    WHERE id = auth.uid()
      AND coalesce(status, 'เปิด') = 'เปิด'
    LIMIT 1
  )
  SELECT CASE
    WHEN auth.uid() IS NULL THEN false
    WHEN NOT EXISTS (SELECT 1 FROM me) THEN false
    WHEN (SELECT role FROM me) = 'admin' THEN true
    WHEN (SELECT role FROM me) = 'subadmin' THEN (
      auth.uid() = target_user_id
      OR EXISTS (
        SELECT 1
        FROM public.app_user_profiles target, me
        WHERE target.id = target_user_id
          AND public.normalize_province_name(target.province) = public.normalize_province_name(me.province)
      )
    )
    WHEN (SELECT role FROM me) = 'user' THEN (
      auth.uid() = target_user_id
      OR EXISTS (
        SELECT 1
        FROM me
        JOIN public.app_user_profiles target ON target.id = target_user_id
        WHERE target.role = 'user'
          AND coalesce(nullif(trim(me.center_code), ''), '') <> ''
          AND (
            replace(lower(trim(coalesce(nullif(trim(target.center_code), ''), target.unit_code, ''))), ' ', '')
              = replace(lower(trim(me.center_code)), ' ', '')
            OR (
              coalesce(nullif(trim(me.legacy_center_key), ''), '') <> ''
              AND trim(coalesce(target.legacy_center_key, '')) = trim(me.legacy_center_key)
            )
          )
      )
    )
    ELSE false
  END;
$$;

-- ปรับนโยบาย RLS ของตาราง justice_fund_applications ให้ใช้ can_access_center() เป็นมาตรฐานเดียวกันทุกตารางรายงาน
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'justice_fund_applications'
  ) THEN
    DROP POLICY IF EXISTS "Allow auth manage justice fund apps" ON public.justice_fund_applications;
    DROP POLICY IF EXISTS "justice_fund_applications_all" ON public.justice_fund_applications;
    CREATE POLICY "justice_fund_applications_all"
      ON public.justice_fund_applications
      FOR ALL
      USING (public.can_access_center(user_id))
      WITH CHECK (public.can_access_center(user_id));
  END IF;
END $$;

-- 2. BEFORE UPDATE Trigger: ป้องกันสิทธิ์ค้างเมื่อคณะทำงานพ้นวาระ หรือประธานพ้นจากตำแหน่งประธาน
--    - เมื่อพ้นวาระ (expired) หรือถูกลบ (deleted): ล้าง verify_token ค้างทันทีไม่ให้กดเปิดบัญชีได้
--    - หากผูกอยู่กับบัญชีกลางของศูนย์ (unit_code NOT LIKE 'CM-%') แล้วพ้นวาระ/ลบ หรือเปลี่ยนจากประธานเป็นตำแหน่งอื่น:
--      ปลด auth_user_id ออกจากแถวนั้นทันที ไม่ให้อดีตประธานล็อกอินหรือรีเซ็ตรหัสผ่านบัญชีกลางได้ต่อ
CREATE OR REPLACE FUNCTION public.guard_committee_account_on_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_unit_code TEXT;
  v_new_inactive BOOLEAN := coalesce(NEW.term_status, 'active') IN ('expired', 'deleted');
  v_was_president BOOLEAN := coalesce(OLD.committee_role, '') LIKE '%ประธาน%' AND coalesce(OLD.committee_role, '') NOT LIKE '%รองประธาน%';
  v_is_president BOOLEAN := coalesce(NEW.committee_role, '') LIKE '%ประธาน%' AND coalesce(NEW.committee_role, '') NOT LIKE '%รองประธาน%';
BEGIN
  IF v_new_inactive THEN
    NEW.verify_token := NULL;
    NEW.verify_token_expires_at := NULL;
  END IF;

  IF NEW.auth_user_id IS NOT NULL AND (v_new_inactive OR (v_was_president AND NOT v_is_president)) THEN
    SELECT p.unit_code
    INTO v_unit_code
    FROM public.app_user_profiles p
    WHERE p.id = NEW.auth_user_id
    LIMIT 1;

    -- หากเป็นบัญชีกลางของศูนย์ (ไม่ใช่บัญชีส่วนตัว CM-%) ให้ปลดการผูกออกจากรายชื่อนี้ทันที
    IF v_unit_code IS NOT NULL AND v_unit_code NOT LIKE 'CM-%' THEN
      NEW.auth_user_id := NULL;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_committee_account_on_lifecycle ON public.mediation_center_committees;
CREATE TRIGGER trg_guard_committee_account_on_lifecycle
  BEFORE UPDATE OF term_status, committee_role
  ON public.mediation_center_committees
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_committee_account_on_lifecycle();

-- 3. AFTER UPDATE Trigger: ซิงก์สถานะและเบอร์มือถือของบัญชีส่วนตัว (CM-%)
--    - พ้นวาระ/ลบ -> ปิดบัญชี CM-% ทันที (status = 'ปิด')
--    - กลับมาดำรงตำแหน่งใหม่ (active) ในศูนย์ที่ยังไม่ยุติ -> เปิดบัญชี CM-% คืนอัตโนมัติ (status = 'เปิด')
CREATE OR REPLACE FUNCTION public.sync_committee_to_user_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_status TEXT := coalesce(NEW.term_status, 'active');
  v_old_status TEXT := coalesce(OLD.term_status, 'active');
  v_center_terminated BOOLEAN := false;
BEGIN
  IF NEW.auth_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF v_new_status IN ('expired', 'deleted') THEN
    UPDATE public.app_user_profiles p
    SET
      status = 'ปิด',
      updated_at = now()
    WHERE p.id = NEW.auth_user_id
      AND p.role = 'user'
      AND p.unit_code LIKE 'CM-%';
    RETURN NEW;
  END IF;

  -- กรณีเปลี่ยนจากพ้นวาระกลับมาดำรงตำแหน่ง (active) ให้ตรวจว่าศูนย์ยังไม่ยุติก่อนเปิดบัญชีคืน
  IF v_new_status = 'active' AND v_old_status IN ('expired', 'deleted') THEN
    IF NEW.center_id IS NOT NULL THEN
      SELECT (public.is_real_order_no(c.termination_order_no) OR coalesce(c.status, '') = 'ยุติ')
      INTO v_center_terminated
      FROM public.mediation_centers c
      WHERE c.id = NEW.center_id
      LIMIT 1;
    END IF;

    UPDATE public.app_user_profiles p
    SET
      phone = CASE WHEN NEW.phone IS DISTINCT FROM OLD.phone THEN NEW.phone ELSE p.phone END,
      status = CASE WHEN coalesce(v_center_terminated, false) THEN 'ปิด' ELSE 'เปิด' END,
      updated_at = now()
    WHERE p.id = NEW.auth_user_id
      AND p.role = 'user'
      AND p.unit_code LIKE 'CM-%';
    RETURN NEW;
  END IF;

  -- กรณีปกติ: ซิงก์เบอร์มือถือส่วนตัวเพื่อรองรับลืมรหัสผ่าน
  IF NEW.phone IS DISTINCT FROM OLD.phone THEN
    UPDATE public.app_user_profiles p
    SET
      phone = NEW.phone,
      updated_at = now()
    WHERE p.id = NEW.auth_user_id
      AND p.role = 'user'
      AND p.unit_code LIKE 'CM-%';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_committee_to_profile ON public.mediation_center_committees;
CREATE TRIGGER trg_sync_committee_to_profile
  AFTER UPDATE OF phone, term_status
  ON public.mediation_center_committees
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_committee_to_user_profile();

-- 4. ล้าง verify_token ค้างของรายชื่อที่พ้นวาระ/ถูกลบอยู่แล้วในฐานข้อมูล (Idempotent)
UPDATE public.mediation_center_committees
SET
  verify_token = NULL,
  verify_token_expires_at = NULL,
  updated_at = now()
WHERE coalesce(term_status, 'active') IN ('expired', 'deleted')
  AND verify_token IS NOT NULL;

-- 5. นำเข้าคิวแก้ไขคณะทำงานที่ค้างรหัสติดลบจากชีตเดิม (เช่น -24) ให้ครบทุกศูนย์ที่เปิดดำเนินการ
--    เพื่อให้เจ้าหน้าที่ดำเนินการจัดชุดและออกคำสั่งแก้ไขต่อในระบบ UMD ได้ทันที
WITH legacy_neg_centers AS (
  SELECT
    c.id AS center_id,
    min(trim(m.amendment_order_no)) AS neg_code
  FROM public.mediation_centers c
  JOIN public.mediation_center_committees m ON m.center_id = c.id
  WHERE public.is_real_order_no(c.order_no)
    AND NOT public.is_real_order_no(c.termination_order_no)
    AND coalesce(c.status, '') <> 'ยุติ'
    AND trim(coalesce(m.amendment_order_no, '')) ~ '^-\d+$'
    AND coalesce(c.has_pending_amendment, false) = false
  GROUP BY c.id
)
UPDATE public.mediation_centers c
SET
  has_pending_amendment = true,
  pending_amendment_data = coalesce(
    c.pending_amendment_data,
    jsonb_build_object(
      'reason', 'นำเข้าจากคิวรอคำสั่งแก้ไขในชีตเดิม (' || l.neg_code || ')',
      'changes', '[]'::jsonb,
      'new_members', '[]'::jsonb,
      'staged_at', now(),
      'legacy_queue_code', l.neg_code
    )
  ),
  updated_at = now()
FROM legacy_neg_centers l
WHERE c.id = l.center_id;
