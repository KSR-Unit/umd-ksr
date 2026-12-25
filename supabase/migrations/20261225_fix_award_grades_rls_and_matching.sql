-- ==============================================================================
-- Migration: แก้ไข RLS ของ mediation_center_grades ด้วยฟังก์ชัน SECURITY DEFINER
-- เพื่อให้ศูนย์ (user) และจังหวัด (subadmin) อ่านสิทธิ์สมัครประกวดองค์กรต้นแบบได้รวดเร็ว (< 5ms)
-- รองรับทั้งการจับคู่ด้วย user_id, unit_code (U-xxxx) และ center_code (ศกช.xx xxxxxx)
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_mediation_centers_norm_code
  ON public.mediation_centers ((replace(lower(trim(coalesce(center_code, ''))), ' ', '')));

CREATE OR REPLACE FUNCTION public.can_read_center_grade(p_user_id UUID, p_unit_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT;
  v_unit TEXT;
  v_center TEXT;
  v_norm_prov TEXT;
  v_target TEXT := replace(lower(trim(coalesce(p_unit_code, ''))), ' ', '');
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  SELECT p.role,
         replace(lower(trim(coalesce(p.unit_code, ''))), ' ', ''),
         replace(lower(trim(coalesce(p.center_code, ''))), ' ', ''),
         public.normalize_province_name(p.province)
  INTO v_role, v_unit, v_center, v_norm_prov
  FROM public.app_user_profiles p
  WHERE p.id = v_uid
  LIMIT 1;

  IF v_role = 'admin' THEN
    RETURN true;
  END IF;

  IF v_role = 'user' THEN
    IF p_user_id IS NOT NULL AND p_user_id = v_uid THEN
      RETURN true;
    END IF;
    IF v_target <> '' AND (v_target = v_unit OR (v_center <> '' AND v_target = v_center)) THEN
      RETURN true;
    END IF;
    IF p_user_id IS NOT NULL THEN
      RETURN public.can_access_center(p_user_id);
    END IF;
    RETURN false;
  END IF;

  IF v_role = 'subadmin' THEN
    IF p_user_id IS NOT NULL AND public.can_access_center(p_user_id) THEN
      RETURN true;
    END IF;
    IF v_target <> '' THEN
      RETURN EXISTS (
        SELECT 1
        FROM public.mediation_centers mc
        WHERE replace(lower(trim(coalesce(mc.center_code, ''))), ' ', '') = v_target
          AND public.normalize_province_name(mc.province) = v_norm_prov
      ) OR EXISTS (
        SELECT 1
        FROM public.app_user_profiles up
        WHERE replace(lower(trim(coalesce(up.unit_code, ''))), ' ', '') = v_target
          AND public.normalize_province_name(up.province) = v_norm_prov
      );
    END IF;
  END IF;

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.can_read_center_grade(UUID, TEXT) TO authenticated;

DROP POLICY IF EXISTS "center_grades_read" ON public.mediation_center_grades;
CREATE POLICY "center_grades_read"
  ON public.mediation_center_grades
  FOR SELECT
  USING (public.can_read_center_grade(user_id, unit_code));
