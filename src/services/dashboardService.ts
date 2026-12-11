import { supabase } from '@/lib/supabase';
import { TRAINING_DEMO_UNIT_CODE } from '@/config/trainingDemoCenter';
import type { DashboardSummary, RecentActivityItem, UserProfile } from '@/types/domain';
import { isTrainingEnv } from '@/utils/env';
import { formatThaiDate } from '@/utils/formatters';

const SUMMARY_CACHE_TTL_MS = 60_000;
const summaryCache = new Map<string, { data: DashboardSummary; expiresAt: number }>();
const inFlightSummary = new Map<string, Promise<DashboardSummary>>();

/** ล้างแคชหน้าหลักภาพรวมเมื่อมีการบันทึก แก้ไข หรือลบข้อมูล */
export function invalidateDashboardCache() {
  summaryCache.clear();
}

function buildDateRange(filterMonth: string, filterYearBE: string) {
  if (!filterYearBE && !filterMonth) return null;
  const now = new Date();
  const defaultFiscalCE = now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();
  const yrCE = filterYearBE ? parseInt(filterYearBE, 10) - 543 : defaultFiscalCE;
  if (filterMonth) {
    const m = parseInt(filterMonth, 10);
    const actualCE = m >= 10 ? yrCE - 1 : yrCE;
    const padM = String(m).padStart(2, '0');
    const lastDay = new Date(actualCE, m, 0).getDate();
    return { start: `${actualCE}-${padM}-01`, end: `${actualCE}-${padM}-${String(lastDay).padStart(2, '0')}` };
  }
  return { start: `${yrCE - 1}-10-01`, end: `${yrCE}-09-30` };
}

export async function fetchDashboardSummary(
  profile: UserProfile,
  filterMonth: string,
  filterYearBE: string
): Promise<DashboardSummary> {
  const cacheKey = `${profile.id}:${profile.role}:${profile.province || ''}:${filterMonth}:${filterYearBE}`;
  const cached = summaryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const existing = inFlightSummary.get(cacheKey);
  if (existing) return existing;

  const task = loadDashboardSummaryFromDb(profile, filterMonth, filterYearBE)
    .then((data) => {
      summaryCache.set(cacheKey, { data, expiresAt: Date.now() + SUMMARY_CACHE_TTL_MS });
      return data;
    })
    .finally(() => {
      inFlightSummary.delete(cacheKey);
    });
  inFlightSummary.set(cacheKey, task);
  return task;
}

async function loadDashboardSummaryFromDb(
  profile: UserProfile,
  filterMonth: string,
  filterYearBE: string
): Promise<DashboardSummary> {
  const now = new Date();
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const targetMonth = filterMonth ? parseInt(filterMonth, 10) : prevMonthDate.getMonth() + 1;
  const targetYear = filterYearBE ? parseInt(filterYearBE, 10) : prevMonthDate.getFullYear() + 543;
  const isGracePeriod = false;
  const range = buildDateRange(filterMonth, filterYearBE);

  const fetchRecent = async (table: string, selectCols: string, dateCol?: string, yearCol?: string) => {
    const useProvJoin = profile.role === 'subadmin' && Boolean(profile.province);
    const cols = useProvJoin ? `${selectCols}, app_user_profiles!inner(province)` : selectCols;
    let q = supabase.from(table).select(cols).eq('status', 'Active');
    if (profile.role === 'user') {
      if (isTrainingEnv() && profile.unit_code === TRAINING_DEMO_UNIT_CODE) {
        q = q.eq('unit_code', TRAINING_DEMO_UNIT_CODE);
      } else {
        q = q.eq('user_id', profile.id);
      }
    } else {
      if (isTrainingEnv()) q = q.neq('unit_code', TRAINING_DEMO_UNIT_CODE);
      if (useProvJoin) q = q.eq('app_user_profiles.province', profile.province);
    }
    if (yearCol && filterYearBE) q = q.eq(yearCol, filterYearBE);
    if (dateCol && range) q = q.gte(dateCol, range.start).lte(dateCol, range.end);
    const { data } = await q.order('created_at', { ascending: false }).limit(4);
    return (data as any[]) || [];
  };

  const fetchSummaryCounts = async () => {
    if (isTrainingEnv() && (profile.role !== 'user' || profile.trainingViewMode)) {
      const { data: { session } } = await supabase.auth.getSession();
      const params = new URLSearchParams({
        action: 'summary',
        userId: profile.role === 'user' ? profile.id : '',
        unitCode: profile.unit_code || '',
        province: profile.role === 'subadmin' ? profile.province || '' : '',
        startDate: range?.start || '',
        endDate: range?.end || '',
        yearBE: filterYearBE || '',
      });
      const res = await fetch(`/api/training/preview-options?${params.toString()}`, {
        headers: { Authorization: `Bearer ${session?.access_token || ''}` },
      });
      if (res.ok) return { data: await res.json() };
    }
    return supabase.rpc('get_dashboard_summary_rpc', {
      p_start_date: range?.start ?? null,
      p_end_date: range?.end ?? null,
      p_year_be: filterYearBE || null,
      p_zero_month: targetMonth,
      p_zero_year: targetYear,
    });
  };

  const [rpcRes, meetings, plans, activities, trainings, emsReports, otherLaws, zeroRes, myMonthRes] = await Promise.all([
    fetchSummaryCounts(),
    fetchRecent('mediation_meetings', 'id, meeting_name, meeting_date, created_at', 'meeting_date'),
    fetchRecent('pmo_center_plans', 'id, title, year, created_at', undefined, 'year'),
    fetchRecent('mediation_activities', 'id, activity_name, activity_date, created_at', 'activity_date'),
    fetchRecent('mediation_trainings', 'id, course_name, training_date, created_at', 'training_date'),
    fetchRecent('dispute_ems_reports', 'id, case_no, end_date_mediation, created_at', 'end_date_mediation'),
    fetchRecent('dispute_other_laws', 'id, dispute_type, report_date, created_at', 'report_date'),
    supabase
      .from('mediation_zero_reports')
      .select('reporter_name, reporter_position, reporter_phone, created_at')
      .eq('user_id', profile.id)
      .eq('month', targetMonth)
      .eq('year', targetYear)
      .eq('status', 'Active')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    profile.role === 'user'
      ? supabase
          .from('dispute_ems_reports')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', profile.id)
          .eq('status', 'Active')
          .gte('end_date_mediation', `${targetYear - 543}-${String(targetMonth).padStart(2, '0')}-01`)
          .lte('end_date_mediation', `${targetYear - 543}-${String(targetMonth).padStart(2, '0')}-${String(new Date(targetYear - 543, targetMonth, 0).getDate()).padStart(2, '0')}`)
      : Promise.resolve({ count: 0 }),
  ]);

  const s = (rpcRes.data || {}) as Record<string, any>;
  const emsCount = Number(s.emsReports) || 0;
  const success = Number(s.successCount) || 0;
  const fail = Number(s.failCount) || 0;

  const recent: RecentActivityItem[] = [];
  const pushRecent = (rows: any[], label: string, titleKey: string, dateKey: string, badgeClass: string, prefix = '') => {
    for (const r of rows) {
      const rawDt = r[dateKey] || r.created_at;
      recent.push({
        id: `${label}-${r.id}`,
        categoryLabel: label,
        title: `${prefix}${r[titleKey] || '-'}`,
        dateDisplay: formatThaiDate(rawDt),
        timestamp: rawDt ? new Date(rawDt).getTime() : 0,
        badgeClass,
      });
    }
  };

  pushRecent(emsReports, 'คดี พ.ร.บ. 2562', 'case_no', 'end_date_mediation', 'bg-blue-50 text-blue-700 border-blue-200', 'คำร้อง ');
  pushRecent(activities, 'กิจกรรมชุมชน', 'activity_name', 'activity_date', 'bg-amber-50 text-amber-800 border-amber-200');
  pushRecent(meetings, 'การประชุม', 'meeting_name', 'meeting_date', 'bg-indigo-50 text-indigo-700 border-indigo-200');
  pushRecent(trainings, 'อบรมพัฒนา', 'course_name', 'training_date', 'bg-purple-50 text-purple-700 border-purple-200');
  pushRecent(otherLaws, 'กฎหมายอื่น', 'dispute_type', 'report_date', 'bg-rose-50 text-rose-700 border-rose-200');
  pushRecent(plans, 'แผนงาน', 'title', 'created_at', 'bg-teal-50 text-teal-700 border-teal-200');
  recent.sort((a, b) => b.timestamp - a.timestamp);

  const hasMonthReport = (myMonthRes.count || 0) > 0;
  const zeroInfo = zeroRes.data
    ? {
        reporter_name: zeroRes.data.reporter_name || '-',
        reporter_position: zeroRes.data.reporter_position || '-',
        reporter_phone: zeroRes.data.reporter_phone || '-',
        created_at: zeroRes.data.created_at,
      }
    : null;
  const myMonthStatus: 'green' | 'yellow' | 'red' = hasMonthReport ? 'green' : zeroInfo ? 'yellow' : 'red';

  return {
    counts: {
      meetings: Number(s.meetings) || 0,
      plans: Number(s.plans) || 0,
      activities: Number(s.activities) || 0,
      trainings: Number(s.trainings) || 0,
      budgets: Number(s.budgets) || 0,
      emsReports: emsCount,
      otherLaws: Number(s.otherLaws) || 0,
    },
    totalBudget: Number(s.totalBudget) || 0,
    totalDisputeValue: Number(s.totalDisputeValue) || 0,
    mediationResults: { success, fail, other: Math.max(0, emsCount - success - fail) },
    recentItems: recent.slice(0, 8),
    targetMonth,
    targetYear,
    isGracePeriod,
    myMonthStatus,
    zeroReportInfo: zeroInfo,
  };
}

export async function submitZeroReport(
  profile: UserProfile,
  month: number,
  yearBE: number,
  reporter: { name: string; position: string; phone: string }
): Promise<void> {
  const { data: existing } = await supabase
    .from('mediation_zero_reports')
    .select('id')
    .eq('user_id', profile.id)
    .eq('month', month)
    .eq('year', yearBE)
    .eq('status', 'Active')
    .maybeSingle();

  if (existing) return;

  const { error } = await supabase.from('mediation_zero_reports').insert([
    {
      user_id: profile.id,
      unit_code: profile.unit_code,
      month,
      year: yearBE,
      reporter_name: reporter.name,
      reporter_position: reporter.position,
      reporter_phone: reporter.phone,
      status: 'Active',
    },
  ]);

  if (error) throw new Error(error.message);
  invalidateDashboardCache();
}
