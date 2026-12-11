import { supabase } from '@/lib/supabase';
import { DEFAULT_OTHER_LAW_OPTIONS } from '@/config/otherLawOptions';
import type { ReportModuleConfig, UserProfile } from '@/types/domain';

export async function fetchModuleLookups(slug: string) {
  if (slug === 'ems-reports') {
    const { data } = await supabase
      .from('dispute_case_statuses')
      .select('case_type, status_name')
      .order('status_name', { ascending: true });
    const map: Record<string, string[]> = {};
    for (const r of data || []) {
      if (!map[r.case_type]) map[r.case_type] = [];
      map[r.case_type].push(r.status_name);
    }
    return { caseStatusMap: map, otherLawOptions: [] as string[] };
  }
  if (slug === 'other-laws') {
    const { data } = await supabase
      .from('dispute_other_law_options')
      .select('display_label')
      .order('display_label', { ascending: true });
    const merged = Array.from(
      new Set([...(data || []).map((d) => d.display_label).filter(Boolean), ...DEFAULT_OTHER_LAW_OPTIONS])
    );
    return { caseStatusMap: {}, otherLawOptions: merged };
  }
  return { caseStatusMap: {}, otherLawOptions: [] as string[] };
}

export async function saveModuleRecord(
  config: ReportModuleConfig,
  profile: UserProfile,
  formValues: Record<string, any>,
  isEdit: boolean
) {
  const allowedKeys = new Set(['user_id', 'unit_code', ...config.fields.map((f) => f.name)]);
  const cleanPayload: Record<string, any> = { status: 'Active', updated_at: new Date().toISOString() };
  for (const k of allowedKeys) {
    if (formValues[k] !== undefined) cleanPayload[k] = formValues[k] === '' ? null : formValues[k];
  }
  if (cleanPayload.value_in_dispute !== undefined) {
    cleanPayload.value_in_dispute = Number(cleanPayload.value_in_dispute) || 0;
  }

  if (isEdit && formValues.id) {
    const { error } = await supabase.from(config.table).update(cleanPayload).eq('id', formValues.id);
    if (error) throw error;
    return 'บันทึกการแก้ไขเรียบร้อยแล้ว';
  }
  cleanPayload.user_id = cleanPayload.user_id || profile.id;
  cleanPayload.unit_code = cleanPayload.unit_code || profile.unit_code;
  const { error } = await supabase.from(config.table).insert([cleanPayload]);
  if (error) throw error;
  return 'เพิ่มข้อมูลใหม่เรียบร้อยแล้ว';
}
