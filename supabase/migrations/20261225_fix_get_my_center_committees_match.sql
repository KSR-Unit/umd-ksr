-- ==============================================================================
-- Migration: แก้ไขบั๊ก get_my_center_committees() จับคู่ศูนย์ผิดจากรหัสสั้น "ศกช."
-- สาเหตุเดิม: ใช้ WHERE ... OR (v_name LIKE '%' || m.center_code || '%') LIMIT 1
-- โดยไม่มีการจัดลำดับความสำคัญ ทำให้ศูนย์ที่ยังไม่มีเลขรหัสเต็ม (center_code = 'ศกช.')
-- ไปจับคู่ทับศูนย์จริงกว่า 2,574 ศูนย์ ส่งผลให้หน้าทำเนียบคณะทำงานแสดงรายชื่อผิดศูนย์
-- และ API สร้างลิงก์ยืนยันตัวตนบล็อกสิทธิ์ 403 (ข้ามศูนย์)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_my_center_committees()
RETURNS TABLE(
  id UUID,
  title TEXT,
  first_name TEXT,
  last_name TEXT,
  committee_role TEXT,
  phone TEXT,
  citizen_id TEXT,
  auth_user_id UUID,
  term_status TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_unit_code TEXT;
  v_center_code TEXT;
  v_legacy_key TEXT;
  v_name TEXT;
  v_center_id UUID;
  v_rowkey TEXT;
BEGIN
  -- 1) หาจากบัญชีคณะทำงานที่ผูก auth_user_id โดยตรงก่อน (ให้ความสำคัญกับสถานะ active ก่อน)
  SELECT c.center_id, c.legacy_center_key
  INTO v_center_id, v_rowkey
  FROM public.mediation_center_committees c
  WHERE c.auth_user_id = auth.uid()
    AND coalesce(c.term_status, 'active') <> 'deleted'
  ORDER BY (coalesce(c.term_status, 'active') = 'active') DESC, c.updated_at DESC NULLS LAST
  LIMIT 1;

  -- 2) หากยังไม่พบ ให้หาจาก app_user_profiles ตามลำดับความแม่นยำ (ห้ามปะปนกับ LIKE รหัสสั้น)
  IF v_center_id IS NULL THEN
    SELECT p.unit_code, p.center_code, p.legacy_center_key, p.name
    INTO v_unit_code, v_center_code, v_legacy_key, v_name
    FROM public.app_user_profiles p
    WHERE p.id = auth.uid()
    LIMIT 1;

    -- 2.1 จับคู่ตรงด้วย legacy_rowkey (แม่นยำที่สุดและใช้ Index ทันที)
    IF v_center_id IS NULL AND coalesce(trim(v_legacy_key), '') <> '' THEN
      SELECT m.id, m.legacy_rowkey
      INTO v_center_id, v_rowkey
      FROM public.mediation_centers m
      WHERE m.legacy_rowkey = trim(v_legacy_key)
      LIMIT 1;
    END IF;

    -- 2.2 จับคู่ตรงด้วย center_code (รองรับทั้งตรงตัวและไม่สนช่องว่าง)
    IF v_center_id IS NULL AND coalesce(trim(v_center_code), '') <> '' THEN
      SELECT m.id, m.legacy_rowkey
      INTO v_center_id, v_rowkey
      FROM public.mediation_centers m
      WHERE m.center_code = trim(v_center_code)
         OR replace(lower(trim(m.center_code)), ' ', '') = replace(lower(trim(v_center_code)), ' ', '')
      ORDER BY (m.center_code = trim(v_center_code)) DESC
      LIMIT 1;
    END IF;

    -- 2.3 จับคู่ตรงด้วย unit_code (สำหรับบัญชีที่ unit_code เป็นรหัสศูนย์โดยตรง)
    IF v_center_id IS NULL AND coalesce(trim(v_unit_code), '') <> '' THEN
      SELECT m.id, m.legacy_rowkey
      INTO v_center_id, v_rowkey
      FROM public.mediation_centers m
      WHERE m.center_code = trim(v_unit_code)
         OR replace(lower(trim(m.center_code)), ' ', '') = replace(lower(trim(v_unit_code)), ' ', '')
      ORDER BY (m.center_code = trim(v_unit_code)) DESC
      LIMIT 1;
    END IF;

    -- 2.4 Fallback สุดท้ายจากชื่อศูนย์ (อนุญาต LIKE เฉพาะรหัสศูนย์สมบูรณ์ >= 8 ตัวอักษรและมีตัวเลข 4 หลักขึ้นไปเท่านั้น)
    IF v_center_id IS NULL AND coalesce(trim(v_name), '') <> '' THEN
      SELECT m.id, m.legacy_rowkey
      INTO v_center_id, v_rowkey
      FROM public.mediation_centers m
      WHERE m.name = trim(v_name)
         OR (
           length(trim(coalesce(m.center_code, ''))) >= 8
           AND m.center_code ~ '[0-9]{4}'
           AND v_name LIKE '%' || trim(m.center_code) || '%'
         )
      ORDER BY (m.name = trim(v_name)) DESC, length(trim(coalesce(m.center_code, ''))) DESC
      LIMIT 1;
    END IF;
  ELSIF v_rowkey IS NULL THEN
    SELECT m.legacy_rowkey INTO v_rowkey
    FROM public.mediation_centers m
    WHERE m.id = v_center_id
    LIMIT 1;
  END IF;

  IF v_center_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT c.id, c.title, c.first_name, c.last_name, c.committee_role,
         c.phone, c.citizen_id, c.auth_user_id, c.term_status
  FROM public.mediation_center_committees c
  WHERE coalesce(c.term_status, 'active') <> 'deleted'
    AND coalesce(trim(c.first_name), '') <> '-'
    AND (
      c.center_id = v_center_id
      OR (coalesce(trim(v_rowkey), '') <> '' AND c.legacy_center_key = v_rowkey)
    )
  ORDER BY c.term_status ASC NULLS LAST, c.first_name ASC NULLS LAST;
END;
$$;
