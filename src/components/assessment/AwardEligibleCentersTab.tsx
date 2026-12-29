'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckSquare, Square, Search, ShieldCheck, Trash2, Loader2, AlertTriangle, Save, RotateCcw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { formatThaiDate } from '@/utils/formatters';
import { isActiveRegisteredCenter, parseOrderSignedDate, resolveRegisteredCutoffDate } from '@/lib/centerEligibility';
import { getGradeTierMinScore, inferCompatibleMinGrade, matchesGradeAndScore, type AwardEligibilityConfig } from '@/config/awardCriteria';
import { DEFAULT_GRADE_TIERS } from '@/config/centerStandards';
import type { GradeTierRule } from '@/types/staffCenters';
import { fetchRegistrySettings } from '@/services/registrySettingsService';

interface CandidateRow {
  id: string;
  center_code: string;
  center_name: string;
  province: string;
  district: string;
  subdistrict: string;
  fiscal_year: string | null;
  grade_tier: string;
  score: number;
  establishedDateIso: string | null;
}

function isIsoOnOrBefore(establishedIso: string | null, cutoffIso: string): boolean {
  if (!cutoffIso) return true;
  if (!establishedIso) return false;
  return establishedIso <= cutoffIso;
}

interface GrantedRow {
  id: string;
  unit_code: string;
  year: string;
  grade: string;
  score: number;
}

export function AwardEligibleCentersTab({
  targetYear,
  endDate,
  eligibilityConfig,
  onApprovedCountChange,
  onSaveEligibility,
}: {
  targetYear: string;
  endDate: string;
  eligibilityConfig: AwardEligibilityConfig;
  onApprovedCountChange?: (count: number) => void;
  onSaveEligibility?: (patch: Partial<AwardEligibilityConfig>) => Promise<void>;
}) {
  const { toast } = useFeedback();
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [granted, setGranted] = useState<GrantedRow[]>([]);
  const [gradeTiers, setGradeTiers] = useState<GradeTierRule[]>(DEFAULT_GRADE_TIERS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [centerLocMap, setCenterLocMap] = useState<Map<string, string>>(new Map());
  const [innerTab, setInnerTab] = useState<'pending' | 'underage' | 'approved'>('pending');

  const defaultEvalYear = eligibilityConfig.required_eval_year || String((parseInt(targetYear, 10) || 2570) - 1);
  const defaultCutoffDate =
    resolveRegisteredCutoffDate(endDate, eligibilityConfig.min_registered_years, eligibilityConfig.registered_before_date) || '';
  const defaultMinScore = eligibilityConfig.min_score ?? 81;

  const [filterYear, setFilterYear] = useState<string>(defaultEvalYear);
  const [filterGrade, setFilterGrade] = useState<string>(eligibilityConfig.min_grade || 'A');
  const [filterMinScore, setFilterMinScore] = useState<number>(defaultMinScore);
  const [filterCutoffDate, setFilterCutoffDate] = useState<string>(defaultCutoffDate);
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState<{
    year: string;
    grade: string;
    minScore: number;
    search: string;
    cutoffDate: string;
  }>({
    year: defaultEvalYear,
    grade: eligibilityConfig.min_grade || 'A',
    minScore: defaultMinScore,
    search: '',
    cutoffDate: defaultCutoffDate,
  });
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchRegistrySettings()
      .then((s) => { if (s.grade_tiers.length > 0) setGradeTiers(s.grade_tiers); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setFilterYear(defaultEvalYear);
    setFilterGrade(eligibilityConfig.min_grade || 'A');
    setFilterMinScore(defaultMinScore);
    setFilterCutoffDate(defaultCutoffDate);
    setApplied({
      year: defaultEvalYear,
      grade: eligibilityConfig.min_grade || 'A',
      minScore: defaultMinScore,
      search: '',
      cutoffDate: defaultCutoffDate,
    });
  }, [defaultEvalYear, eligibilityConfig.min_grade, defaultMinScore, defaultCutoffDate]);

  const minA = getGradeTierMinScore('A', gradeTiers);
  const minB = getGradeTierMinScore('B', gradeTiers);
  const minC = getGradeTierMinScore('C', gradeTiers);

  const loadData = useCallback(async (yrFilter: string) => {
    setLoading(true);
    try {
      const aSel = 'id, center_code, center_name, province, district, subdistrict, fiscal_year, grade_tier, raw_data';
      const buildAssPage = (from: number, to: number) => {
        let q = supabase
          .from('mediation_center_assessments')
          .select(aSel)
          .eq('assessment_type', 'annual')
          .ilike('center_code', 'ศกช.%')
          .order('id', { ascending: true });
        if (yrFilter !== 'all') q = q.eq('fiscal_year', yrFilter);
        return q.range(from, to);
      };

      const cSel = 'id, center_code, status, order_no, order_year, termination_order_no, termination_order_year, established_date, order_date_day, order_date_month, order_date_year, subdistrict, district, province';
      const buildCenterPage = (from: number, to: number) =>
        supabase.from('mediation_centers').select(cSel).order('id', { ascending: true }).range(from, to);

      const [p0, p1, p2, { data: grRows }, ...centerPages] = await Promise.all([
        buildAssPage(0, 999),
        buildAssPage(1000, 1999),
        buildAssPage(2000, 2999),
        supabase.from('mediation_center_grades').select('id, unit_code, year, grade, score').eq('year', targetYear).order('unit_code', { ascending: true }),
        buildCenterPage(0, 999),
        buildCenterPage(1000, 1999),
        buildCenterPage(2000, 2999),
        buildCenterPage(3000, 3999),
      ]);

      const assRows = [...(p0.data || []), ...(p1.data || []), ...(p2.data || [])];
      if ((p2.data || []).length === 1000) {
        for (let offset = 3000; offset < 12000; offset += 1000) {
          const { data: extra } = await buildAssPage(offset, offset + 999);
          if (!extra || extra.length === 0) break;
          assRows.push(...extra);
          if (extra.length < 1000) break;
        }
      }
      const allCenters = centerPages.flatMap((p) => p.data || []);
      const centerMap = new Map<string, any>();
      const locMap = new Map<string, string>();
      allCenters.forEach((c: any) => {
        const code = String(c.center_code || '').trim().toUpperCase();
        if (!code) return;
        centerMap.set(code, c);
        locMap.set(code, formatThaiArea(c.subdistrict, c.district, c.province, true));
      });
      setCenterLocMap(locMap);

      const dedup = new Map<string, CandidateRow>();
      for (const r of assRows) {
        const code = String(r.center_code || '').trim();
        const key = code.toUpperCase();
        const cRow = centerMap.get(key);
        if (!cRow) continue;
        if (eligibilityConfig.require_active_center && !isActiveRegisteredCenter(cRow)) continue;
        const score = Number(((r.raw_data || {}) as Record<string, any>).total_score ?? 0);
        const prev = dedup.get(key);
        if (prev && prev.score >= score) continue;
        const signed = parseOrderSignedDate(cRow);
        dedup.set(key, {
          id: r.id,
          center_code: code,
          center_name: r.center_name || '-',
          province: r.province || '',
          district: r.district || '',
          subdistrict: r.subdistrict || '',
          fiscal_year: r.fiscal_year,
          grade_tier: r.grade_tier || '-',
          score,
          establishedDateIso: signed ? `${signed.getFullYear()}-${String(signed.getMonth() + 1).padStart(2, '0')}-${String(signed.getDate()).padStart(2, '0')}` : null,
        });
      }

      setCandidates(Array.from(dedup.values()).sort((a, b) => a.center_code.localeCompare(b.center_code)));
      const grList = (grRows as GrantedRow[]) || [];
      setGranted(grList);
      onApprovedCountChange?.(grList.length);
    } finally {
      setLoading(false);
    }
  }, [targetYear, eligibilityConfig.require_active_center, onApprovedCountChange]);

  useEffect(() => {
    loadData(applied.year);
  }, [loadData, applied.year]);

  const grantedSet = useMemo(() => new Set(granted.map((g) => g.unit_code.toUpperCase())), [granted]);

  const matched = useMemo(() => {
    const q = applied.search.trim().toLowerCase();
    return candidates.filter((c) => {
      if (!matchesGradeAndScore(c.grade_tier, c.score, applied.grade, applied.minScore)) return false;
      if (q && !c.center_code.toLowerCase().includes(q) && !c.center_name.toLowerCase().includes(q) && !c.province.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [candidates, applied]);

  const pendingRows = useMemo(
    () => matched.filter((c) => isIsoOnOrBefore(c.establishedDateIso, applied.cutoffDate) && !grantedSet.has(c.center_code.toUpperCase())),
    [matched, applied.cutoffDate, grantedSet]
  );
  const underageRows = useMemo(
    () => matched.filter((c) => !isIsoOnOrBefore(c.establishedDateIso, applied.cutoffDate) && !grantedSet.has(c.center_code.toUpperCase())),
    [matched, applied.cutoffDate, grantedSet]
  );
  const filterDiffersFromConfig =
    (applied.year !== 'all' && applied.year !== defaultEvalYear) ||
    applied.grade !== (eligibilityConfig.min_grade || 'A') ||
    applied.minScore !== defaultMinScore ||
    applied.cutoffDate !== defaultCutoffDate;
  const selectedCodes = useMemo(() => pendingRows.filter((c) => selected[c.center_code]), [pendingRows, selected]);
  const allSelected = pendingRows.length > 0 && selectedCodes.length === pendingRows.length;

  const toggleAll = () => {
    if (allSelected) { setSelected({}); return; }
    const next: Record<string, boolean> = {};
    pendingRows.forEach((c) => { next[c.center_code] = true; });
    setSelected(next);
  };

  const handleGrantSelected = async () => {
    if (selectedCodes.length === 0) return;
    setSaving(true);
    try {
      const payload = selectedCodes.map((c) => ({
        unit_code: c.center_code.toUpperCase(),
        year: targetYear,
        grade: c.grade_tier,
        score: c.score,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from('mediation_center_grades').upsert(payload, { onConflict: 'unit_code,year' });
      if (error) { toast(error.message, 'error'); return; }
      toast(`เปิดสิทธิ์สมัครประกวดปี ${targetYear} ให้ ${payload.length.toLocaleString('th-TH')} ศูนย์เรียบร้อยแล้ว`);
      setSelected({});
      loadData(applied.year);
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (unitCode: string) => {
    const { error } = await supabase.from('mediation_center_grades').delete().eq('unit_code', unitCode).eq('year', targetYear);
    if (error) toast(error.message, 'error');
    else { toast(`ยกเลิกสิทธิ์ ${unitCode} ปี ${targetYear} แล้ว`); loadData(applied.year); }
  };

  const yrNum = parseInt(targetYear, 10) || 2570;
  const evalYearOpts = [String(yrNum - 1), String(yrNum - 2), String(yrNum - 3)];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs leading-relaxed text-blue-950">
        เกณฑ์คัดกรองปีประกวด <strong>{targetYear}</strong>: ศูนย์ขึ้นทะเบียนไม่ยุติ • ผลประเมินประจำปี <strong>{applied.year === 'all' ? 'ทุกปี' : applied.year}</strong> ระดับ <strong>{applied.grade === 'all' ? 'ทุกระดับ' : `${applied.grade} ขึ้นไป`}</strong> (ตั้งแต่ <strong>{applied.minScore}</strong> คะแนน) • ขึ้นทะเบียนไม่เกินวันที่ <strong>{applied.cutoffDate ? formatThaiDate(applied.cutoffDate, true) : 'ไม่จำกัดวันที่'}</strong>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setApplied({ year: filterYear, grade: filterGrade, minScore: filterMinScore, search, cutoffDate: filterCutoffDate });
          setSelected({});
        }}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
      >
        <div className="space-y-1 lg:col-span-3">
          <label htmlFor="flt-search" className="block text-[11px] font-bold text-slate-600">ค้นหาศูนย์</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input id="flt-search" type="text" placeholder="รหัส / ชื่อศูนย์ / จังหวัด..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-base sm:text-sm" />
          </div>
        </div>
        <div className="space-y-1 lg:col-span-2">
          <label htmlFor="flt-year" className="block text-[11px] font-bold text-slate-600">1. ปีผลประเมิน</label>
          <select id="flt-year" value={filterYear} onChange={(e) => setFilterYear(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm">
            {evalYearOpts.map((y) => <option key={y} value={y}>ปี {y}</option>)}
            <option value="all">ทุกปีประเมิน</option>
          </select>
        </div>
        <div className="space-y-1 lg:col-span-2">
          <label htmlFor="flt-grade" className="block text-[11px] font-bold text-slate-600">2. ระดับเกรด</label>
          <select
            id="flt-grade"
            value={filterGrade}
            onChange={(e) => {
              const g = e.target.value;
              setFilterGrade(g);
              setFilterMinScore(getGradeTierMinScore(g, gradeTiers));
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-base sm:text-sm"
          >
            <option value="A">ระดับดีเด่น A ({minA}+)</option>
            <option value="B">ระดับดีมาก B ขึ้นไป ({minB}+)</option>
            <option value="C">ระดับดี C ขึ้นไป ({minC}+)</option>
            <option value="all">ทุกระดับเกรด</option>
          </select>
        </div>
        <div className="space-y-1 lg:col-span-1">
          <label htmlFor="flt-score" className="block text-[11px] font-bold text-slate-600">คะแนนขั้นต่ำ</label>
          <input
            id="flt-score"
            type="number"
            min={0}
            max={100}
            step="0.01"
            value={filterMinScore}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const sc = Math.max(0, Math.min(100, Number(e.target.value) || 0));
              setFilterMinScore(sc);
              const cur = (['A', 'B', 'C', 'all'].includes(filterGrade) ? filterGrade : 'all') as AwardEligibilityConfig['min_grade'];
              setFilterGrade(inferCompatibleMinGrade(cur, sc, gradeTiers));
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-base font-semibold sm:text-sm"
          />
        </div>
        <div className="space-y-1 lg:col-span-2">
          <label htmlFor="flt-cutoff" className="block text-[11px] font-bold text-slate-600">3. ขึ้นทะเบียนไม่เกินวันที่</label>
          <input id="flt-cutoff" type="date" value={filterCutoffDate} onChange={(e) => setFilterCutoffDate(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-base sm:text-sm" />
        </div>
        <div className="lg:col-span-2">
          <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700">
            <Search className="h-4 w-4" /><span>คัดกรอง</span>
          </button>
        </div>
      </form>

      {filterDiffersFromConfig && (
        <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              เงื่อนไขที่กรองอยู่ (ปี {applied.year === 'all' ? 'ทุกปี' : applied.year} • ระดับ {applied.grade} ตั้งแต่ {applied.minScore} คะแนน • ไม่เกิน {applied.cutoffDate ? formatThaiDate(applied.cutoffDate, true) : 'ไม่จำกัดวันที่'}) ต่างจากเกณฑ์กลาง หากต้องการให้ศูนย์ที่อนุมัติล็อกอินสมัครได้ตรงกัน กรุณากดบันทึกเป็นเกณฑ์กลาง
            </span>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {onSaveEligibility && (
              <button
                type="button"
                disabled={savingConfig}
                onClick={async () => {
                  setSavingConfig(true);
                  try {
                    await onSaveEligibility({
                      required_eval_year: applied.year === 'all' ? defaultEvalYear : applied.year,
                      min_grade: (['A', 'B', 'C', 'all'].includes(applied.grade) ? applied.grade : 'A') as AwardEligibilityConfig['min_grade'],
                      min_score: applied.minScore,
                      registered_before_date: applied.cutoffDate || null,
                    });
                  } finally {
                    setSavingConfig(false);
                  }
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                {savingConfig ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>บันทึกเป็นเกณฑ์กลาง</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFilterYear(defaultEvalYear);
                setFilterGrade(eligibilityConfig.min_grade || 'A');
                setFilterMinScore(defaultMinScore);
                setFilterCutoffDate(defaultCutoffDate);
                setApplied({
                  year: defaultEvalYear,
                  grade: eligibilityConfig.min_grade || 'A',
                  minScore: defaultMinScore,
                  search: '',
                  cutoffDate: defaultCutoffDate,
                });
                setSelected({});
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /><span>คืนค่าเกณฑ์กลาง</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button type="button" onClick={() => setInnerTab('pending')} className={`min-h-11 rounded-xl px-4 py-2 text-sm font-bold transition ${innerTab === 'pending' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`}>
          ผ่านครบทุกเกณฑ์ / รออนุมัติ ({pendingRows.length.toLocaleString('th-TH')})
        </button>
        {underageRows.length > 0 && (
          <button type="button" onClick={() => setInnerTab('underage')} className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${innerTab === 'underage' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-800 hover:bg-amber-100'}`}>
            <AlertTriangle className="h-4 w-4" /><span>ขึ้นทะเบียนหลังวันตัดรอบ ({underageRows.length.toLocaleString('th-TH')})</span>
          </button>
        )}
        <button type="button" onClick={() => setInnerTab('approved')} className={`min-h-11 rounded-xl px-4 py-2 text-sm font-bold transition ${innerTab === 'approved' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'}`}>
          อนุมัติสิทธิ์ปี {targetYear} แล้ว ({granted.length.toLocaleString('th-TH')})
        </button>
      </div>

      {innerTab === 'pending' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <button type="button" onClick={toggleAll} className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-slate-700 hover:text-blue-700">
              {allSelected ? <CheckSquare className="h-4 w-4 text-blue-600" /> : <Square className="h-4 w-4" />}
              <span>เลือกทั้งหมด ({pendingRows.length.toLocaleString('th-TH')} ศูนย์)</span>
            </button>
            <button type="button" disabled={saving || selectedCodes.length === 0} onClick={handleGrantSelected} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              <span>เปิดสิทธิ์สมัครปี {targetYear} ({selectedCodes.length.toLocaleString('th-TH')})</span>
            </button>
          </div>
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">กำลังโหลดรายชื่อศูนย์...</p>
          ) : pendingRows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">ไม่พบศูนย์ที่รอคัดกรองตามเงื่อนไขที่เลือก</p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {pendingRows.map((c) => {
                const isChecked = Boolean(selected[c.center_code]);
                return (
                  <div key={c.id} onClick={() => setSelected((p) => ({ ...p, [c.center_code]: !p[c.center_code] }))} className={`cursor-pointer rounded-xl border p-3.5 text-xs transition ${isChecked ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-slate-900"><input type="checkbox" checked={isChecked} onChange={() => {}} className="h-4 w-4 rounded" /><span>{c.center_code}</span></div>
                      <span className="font-bold text-emerald-700">{c.grade_tier} ({Number.isInteger(c.score) ? c.score : c.score.toFixed(2)})</span>
                    </div>
                    <p className="mt-1 truncate text-slate-600">{formatThaiArea(c.subdistrict, c.district, c.province, true)}</p>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {innerTab === 'underage' && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {underageRows.map((c) => (
            <div key={c.id} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <span className="font-bold text-slate-900">{c.center_code}</span>
                <span className="font-bold text-amber-800">{c.grade_tier} ({Number.isInteger(c.score) ? c.score : c.score.toFixed(2)})</span>
              </div>
              <p className="mt-1 truncate text-slate-700">{c.center_name}</p>
              <p className="mt-1 text-[11px] font-semibold text-amber-900">ขึ้นทะเบียนวันที่ {c.establishedDateIso ? formatThaiDate(c.establishedDateIso, true) : 'ไม่ระบุ'} (หลังวันตัดรอบ {applied.cutoffDate ? formatThaiDate(applied.cutoffDate, true) : '-'})</p>
            </div>
          ))}
        </div>
      )}

      {innerTab === 'approved' && (
        granted.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">ยังไม่มีศูนย์ที่ได้รับอนุมัติสิทธิ์ในปี {targetYear}</p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {granted.map((g) => (
              <div key={g.id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-slate-900">{g.unit_code}</span>
                  <span className="font-bold text-emerald-700">อนุมัติ • {g.grade} ({Number.isInteger(Number(g.score)) ? g.score : Number(g.score).toFixed(2)})</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-emerald-100 pt-1.5">
                  <span className="truncate text-slate-600">{centerLocMap.get(String(g.unit_code || '').trim().toUpperCase()) || '-'}</span>
                  <button type="button" title="ยกเลิกสิทธิ์" aria-label="ยกเลิกสิทธิ์" onClick={() => handleRevoke(g.unit_code)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </div>
  );
}
