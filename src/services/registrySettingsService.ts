import { supabase } from '@/lib/supabase';
import {
  ANNUAL_DOMAINS,
  DEFAULT_GRADE_TIERS,
  ESTABLISHMENT_DOMAINS,
  type DomainDef,
} from '@/config/centerStandards';
import { VENUE_CATEGORIES, type VenueCategory } from '@/config/venueOptions';
import type { GradeTierRule, RegistrySettings } from '@/types/staffCenters';

const DEFAULT_REQUIRED_ROLES = [
  'ประธานคณะทำงาน',
  'รองประธานคณะทำงาน',
  'เหรัญญิกและคณะทำงาน',
  'เลขานุการและคณะทำงาน',
  'คณะทำงาน',
];

export function getDefaultRegistrySettings(): RegistrySettings {
  return {
    committee_quota: 15,
    pass_threshold: 50,
    verify_link_ttl_minutes: 1440,
    lock_past_assessments: true,
    registrar_name: 'นางสาวนันทรัศมิ์ เทพดลไชย',
    registrar_position_1: 'รองปลัดกระทรวงยุติธรรม',
    registrar_position_2: 'รักษาราชการแทนอธิบดีกรมคุ้มครองสิทธิและเสรีภาพ',
    default_term_years: 3,
    required_roles: [...DEFAULT_REQUIRED_ROLES],
    grade_tiers: DEFAULT_GRADE_TIERS.map((g) => ({ ...g })),
    venue_categories: VENUE_CATEGORIES.map((v) => ({
      venueType: v.venueType,
      organizations: [...v.organizations],
    })),
    establishment_domains: structuredClone(ESTABLISHMENT_DOMAINS),
    annual_domains: structuredClone(ANNUAL_DOMAINS),
  };
}

let cachedSettings: RegistrySettings | null = null;
let cachedAt = 0;
let inflightPromise: Promise<RegistrySettings> | null = null;
const CACHE_TTL_MS = 60_000;

export function clearRegistrySettingsCache() {
  cachedSettings = null;
  cachedAt = 0;
  inflightPromise = null;
}

function normalizeSettings(raw?: Record<string, any> | null): RegistrySettings {
  const defaults = getDefaultRegistrySettings();
  if (!raw) return defaults;
  return {
    committee_quota: Number(raw.committee_quota) > 0 ? Number(raw.committee_quota) : defaults.committee_quota,
    pass_threshold: Number.isFinite(Number(raw.pass_threshold)) ? Number(raw.pass_threshold) : defaults.pass_threshold,
    verify_link_ttl_minutes:
      Number(raw.verify_link_ttl_minutes) >= 5 ? Number(raw.verify_link_ttl_minutes) : defaults.verify_link_ttl_minutes,
    lock_past_assessments:
      typeof raw.lock_past_assessments === 'boolean' ? raw.lock_past_assessments : defaults.lock_past_assessments,
    registrar_name:
      typeof raw.registrar_name === 'string' && raw.registrar_name.trim()
        ? raw.registrar_name.trim()
        : defaults.registrar_name,
    registrar_position_1:
      typeof raw.registrar_position_1 === 'string' ? raw.registrar_position_1.trim() : defaults.registrar_position_1,
    registrar_position_2:
      typeof raw.registrar_position_2 === 'string' ? raw.registrar_position_2.trim() : defaults.registrar_position_2,
    default_term_years:
      Number(raw.default_term_years) >= 1 && Number(raw.default_term_years) <= 10
        ? Math.round(Number(raw.default_term_years))
        : defaults.default_term_years,
    required_roles:
      Array.isArray(raw.required_roles) && raw.required_roles.length > 0
        ? (raw.required_roles as string[])
        : defaults.required_roles,
    grade_tiers:
      Array.isArray(raw.grade_tiers) && raw.grade_tiers.length > 0
        ? (raw.grade_tiers as GradeTierRule[])
        : defaults.grade_tiers,
    venue_categories:
      Array.isArray(raw.venue_categories) && raw.venue_categories.length > 0
        ? (raw.venue_categories as VenueCategory[])
        : defaults.venue_categories,
    establishment_domains:
      Array.isArray(raw.establishment_domains) && raw.establishment_domains.length > 0
        ? (raw.establishment_domains as DomainDef[])
        : defaults.establishment_domains,
    annual_domains:
      Array.isArray(raw.annual_domains) && raw.annual_domains.length > 0
        ? (raw.annual_domains as DomainDef[])
        : defaults.annual_domains,
  };
}

export async function fetchRegistrySettings(forceRefresh = false): Promise<RegistrySettings> {
  if (!forceRefresh && cachedSettings && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedSettings;
  }
  if (!forceRefresh && inflightPromise) {
    return inflightPromise;
  }

  inflightPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from('mediation_registry_settings')
        .select('committee_quota, pass_threshold, verify_link_ttl_minutes, lock_past_assessments, registrar_name, registrar_position_1, registrar_position_2, default_term_years, required_roles, grade_tiers, venue_categories, establishment_domains, annual_domains')
        .eq('id', 1)
        .maybeSingle();
      if (error) return getDefaultRegistrySettings();
      const merged = normalizeSettings(data);
      cachedSettings = merged;
      cachedAt = Date.now();
      return merged;
    } finally {
      inflightPromise = null;
    }
  })();

  return inflightPromise;
}

export async function saveRegistrySettings(payload: Partial<RegistrySettings>, userId?: string): Promise<RegistrySettings> {
  const current = await fetchRegistrySettings(true);
  const next: RegistrySettings = {
    committee_quota: payload.committee_quota ?? current.committee_quota,
    pass_threshold: payload.pass_threshold ?? current.pass_threshold,
    verify_link_ttl_minutes: payload.verify_link_ttl_minutes ?? current.verify_link_ttl_minutes,
    lock_past_assessments: payload.lock_past_assessments ?? current.lock_past_assessments,
    registrar_name: payload.registrar_name ?? current.registrar_name,
    registrar_position_1: payload.registrar_position_1 ?? current.registrar_position_1,
    registrar_position_2: payload.registrar_position_2 ?? current.registrar_position_2,
    default_term_years: payload.default_term_years ?? current.default_term_years,
    required_roles: payload.required_roles ?? current.required_roles,
    grade_tiers: payload.grade_tiers ?? current.grade_tiers,
    venue_categories: payload.venue_categories ?? current.venue_categories,
    establishment_domains: payload.establishment_domains ?? current.establishment_domains,
    annual_domains: payload.annual_domains ?? current.annual_domains,
  };

  const { error } = await supabase.from('mediation_registry_settings').upsert({
    id: 1,
    ...next,
    updated_by: userId || null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  clearRegistrySettingsCache();
  cachedSettings = next;
  cachedAt = Date.now();
  return next;
}

export function getCurrentThaiFiscalYear(): number {
  const now = new Date();
  return now.getFullYear() + 543 + (now.getMonth() >= 9 ? 1 : 0);
}

export function getDynamicFiscalYears(extraYears: string[] = []): string[] {
  const thaiFiscalBase = getCurrentThaiFiscalYear();
  const set = new Set<string>();
  for (let y = thaiFiscalBase + 1; y >= 2563; y--) {
    set.add(String(y));
  }
  for (const y of extraYears) {
    const clean = String(y || '').trim();
    if (/^\d{4}$/.test(clean)) set.add(clean);
  }
  return Array.from(set).sort((a, b) => Number(b) - Number(a));
}
