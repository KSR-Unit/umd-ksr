'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckSquare, Square, Search, ShieldCheck, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { formatThaiDate } from '@/utils/formatters';
import { isActiveRegisteredCenter, parseOrderSignedDate, resolveRegisteredCutoffDate } from '@/lib/centerEligibility';
import { matchesGradeAndScore, type AwardEligibilityConfig } from '@/config/awardCriteria';
import { DEFAULT_GRADE_TIERS } from '@/config/centerStandards';
import type { GradeTierRule } from '@/types/staffCenters';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import { AwardEligibilityFilterCard, type AnnualYearOption } from './AwardEligibilityFilterCard';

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
  isActive: boolean;
  establishedDateIso: string | null;
}

interface GrantedRow {
  id: string;
  unit_code: string;
  year: string;
  grade: string;
  score: number;
}

function isIsoOnOrBefore(establishedIso: string | null, cutoffIso: string | null): boolean {
  if (!cutoffIso) return true;
  if (!establishedIso) return false;
  return establishedIso <= cutoffIso;
}

export function AwardEligibleCentersTab({
  targetYear,
  endDate,
  eligibilityConfig,
  readOnly = false,
  onApprovedCountChange,
  onSaveEligibility,
}: {
  targetYear: string;
  endDate: string;
  eligibilityConfig: AwardEligibilityConfig;
  readOnly?: boolean;
  onApprovedCountChange?: (count: number) => void;
  onSaveEligibility?: (patch: Partial<AwardEligibilityConfig>) => Promise<void>;
}) {
  const { toast, confirm } = useFeedback();
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [granted, setGranted] = useState<GrantedRow[]>([]);
  const [gradeTiers, setGradeTiers] = useState<GradeTierRule[]>(DEFAULT_GRADE_TIERS);
  const [yearOptions, setYearOptions] = useState<AnnualYearOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [revokingCode, setRevokingCode] = useState<string | null>(null);
  const [revokingBulk, setRevokingBulk] = useState(false);
  const [centerLocMap, setCenterLocMap] = useState<Map<string, string>>(new Map());
  const [innerTab, setInnerTab] = useState<'pending' | 'underage' | 'approved'>('pending');
  const [draft, setDraft] = useState<AwardEligibilityConfig>(eligibilityConfig);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [selectedApproved, setSelectedApproved] = useState<Record<string, boolean>>({});

  useEffect(() => { setDraft(eligibilityConfig); }, [eligibilityConfig]);

  useEffect(() => {
    fetchRegistrySettings()
      .then((s) => { if (s.grade_tiers.length > 0) setGradeTiers(s.grade_tiers); })
      .catch(() => {});
    supabase.auth.getSession().then(async ({ data: sess }) => {
      const res = await fetch('/api/award/eligibility-meta?mode=years', {
        headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` },
      });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.years)) setYearOptions(json.years);
      }
    }).catch(() => {});
  }, []);

  const loadData = useCallback(async (yrFilter: string) => {
    setLoading(true);
    try {
      const aSel = 'id, center_code, center_name, province, district, subdistrict, fiscal_year, grade_tier, raw_data';
      const buildAssPage = (from: number, to: number) =>
        supabase
          .from('mediation_center_assessments')
          .select(aSel)
          .eq('assessment_type', 'annual')
          .eq('fiscal_year', yrFilter)
          .ilike('center_code', 'ศกช.%')
          .order('id', { ascending: true })
          .range(from, to);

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

      const centerMap = new Map<string, any>();
      const locMap = new Map<string, string>();
      for (const c of centerPages.flatMap((p) => p.data || [])) {
        const code = String(c.center_code || '').trim().toUpperCase();
        if (!code) continue;
        centerMap.set(code, c);
        locMap.set(code, formatThaiArea(c.subdistrict, c.district, c.province, true));
      }
      setCenterLocMap(locMap);

      const dedup = new Map<string, CandidateRow>();
      for (const r of assRows) {
        const code = String(r.center_code || '').trim();
        const key = code.toUpperCase();
        const cRow = centerMap.get(key);
        if (!cRow) continue;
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
          isActive: isActiveRegisteredCenter(cRow),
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
  }, [targetYear, onApprovedCountChange]);

  useEffect(() => {
    if (draft.required_eval_year) loadData(draft.required_eval_year);
  }, [loadData, draft.required_eval_year]);

  const effectiveCutoff = resolveRegisteredCutoffDate(endDate, draft.min_registered_years, draft.registered_before_date);
  const grantedSet = useMemo(() => new Set(granted.map((g) => g.unit_code.toUpperCase())), [granted]);

  const matched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((c) => {
      if (draft.require_active_center && !c.isActive) return false;
      if (!matchesGradeAndScore(c.grade_tier, c.score, draft.min_grade, draft.min_score)) return false;
      if (q && !c.center_code.toLowerCase().includes(q) && !c.center_name.toLowerCase().includes(q) && !c.province.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [candidates, draft.require_active_center, draft.min_grade, draft.min_score, search]);

  const pendingRows = useMemo(
    () => matched.filter((c) => isIsoOnOrBefore(c.establishedDateIso, effectiveCutoff) && !grantedSet.has(c.center_code.toUpperCase())),
    [matched, effectiveCutoff, grantedSet]
  );
  const underageRows = useMemo(
    () => matched.filter((c) => !isIsoOnOrBefore(c.establishedDateIso, effectiveCutoff) && !grantedSet.has(c.center_code.toUpperCase())),
    [matched, effectiveCutoff, grantedSet]
  );
  const selectedCodes = useMemo(() => pendingRows.filter((c) => selected[c.center_code]), [pendingRows, selected]);
  const allSelected = pendingRows.length > 0 && selectedCodes.length === pendingRows.length;

  const filteredGranted = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return granted;
    return granted.filter((g) => {
      const loc = centerLocMap.get(String(g.unit_code || '').trim().toUpperCase()) || '';
      return g.unit_code.toLowerCase().includes(q) || loc.toLowerCase().includes(q);
    });
  }, [granted, search, centerLocMap]);
  const selectedApprovedRows = useMemo(
    () => filteredGranted.filter((g) => selectedApproved[g.unit_code]),
    [filteredGranted, selectedApproved]
  );
  const allApprovedSelected = filteredGranted.length > 0 && selectedApprovedRows.length === filteredGranted.length;

  const toggleAll = () => {
    if (allSelected) { setSelected({}); return; }
    const next: Record<string, boolean> = {};
    pendingRows.forEach((c) => { next[c.center_code] = true; });
    setSelected(next);
  };

  const toggleAllApproved = () => {
    if (allApprovedSelected) { setSelectedApproved({}); return; }
    const next: Record<string, boolean> = {};
    filteredGranted.forEach((g) => { next[g.unit_code] = true; });
    setSelectedApproved(next);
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
      loadData(draft.required_eval_year);
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (unitCode: string) => {
    if (revokingCode === unitCode || revokingBulk) return;
    setRevokingCode(unitCode);
    try {
      const { error } = await supabase.from('mediation_center_grades').delete().eq('unit_code', unitCode).eq('year', targetYear);
      if (error) toast(error.message, 'error');
      else {
        toast(`ยกเลิกสิทธิ์ ${unitCode} ปี ${targetYear} แล้ว`);
        setSelectedApproved((p) => { const n = { ...p }; delete n[unitCode]; return n; });
        loadData(draft.required_eval_year);
      }
    } finally {
      setRevokingCode(null);
    }
  };

  const handleRevokeSelected = async () => {
    if (selectedApprovedRows.length === 0 || revokingBulk) return;
    const ok = await confirm({
      title: `ยืนยันยกเลิกสิทธิ์ปี ${targetYear} จำนวน ${selectedApprovedRows.length.toLocaleString('th-TH')} ศูนย์`,
      message: 'ศูนย์ที่ถูกยกเลิกสิทธิ์จะย้ายกลับไปอยู่แท็บรออนุมัติ (สามารถกดเปิดสิทธิ์ใหม่ได้ภายหลัง)',
      confirmLabel: 'ยืนยันยกเลิกสิทธิ์ทั้งหมดที่เลือก',
      destructive: true,
    });
    if (!ok) return;
    setRevokingBulk(true);
    try {
      const codes = selectedApprovedRows.map((g) => g.unit_code);
      for (let i = 0; i < codes.length; i += 200) {
        const chunk = codes.slice(i, i + 200);
        const { error } = await supabase.from('mediation_center_grades').delete().in('unit_code', chunk).eq('year', targetYear);
        if (error) { toast(error.message, 'error'); return; }
      }
      toast(`ยกเลิกสิทธิ์ปี ${targetYear} จำนวน ${codes.length.toLocaleString('th-TH')} ศูนย์เรียบร้อยแล้ว`);
      setSelectedApproved({});
      loadData(draft.required_eval_year);
    } finally {
      setRevokingBulk(false);
    }
  };

  return (
    <div className="space-y-4">
      <AwardEligibilityFilterCard
        targetYear={targetYear}
        endDate={endDate}
        draft={draft}
        savedConfig={eligibilityConfig}
        yearOptions={yearOptions}
        gradeTiers={gradeTiers}
        readOnly={readOnly}
        saving={savingConfig}
        onChange={(next) => { setDraft(next); setSelected({}); }}
        onRevert={() => { setDraft(eligibilityConfig); setSelected({}); }}
        onSave={async () => {
          if (!onSaveEligibility) return;
          setSavingConfig(true);
          try { await onSaveEligibility(draft); } finally { setSavingConfig(false); }
        }}
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setInnerTab('pending')} className={`min-h-10 rounded-xl px-3.5 py-2 text-xs font-bold transition ${innerTab === 'pending' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
            ผ่านครบทุกเกณฑ์ / รออนุมัติ ({pendingRows.length.toLocaleString('th-TH')})
          </button>
          {underageRows.length > 0 && (
            <button type="button" onClick={() => setInnerTab('underage')} className={`inline-flex min-h-10 items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold transition ${innerTab === 'underage' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-800 hover:bg-amber-100'}`}>
              <AlertTriangle className="h-3.5 w-3.5" /><span>ขึ้นทะเบียนหลังวันตัดรอบ ({underageRows.length.toLocaleString('th-TH')})</span>
            </button>
          )}
          <button type="button" onClick={() => setInnerTab('approved')} className={`min-h-10 rounded-xl px-3.5 py-2 text-xs font-bold transition ${innerTab === 'approved' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
            อนุมัติสิทธิ์ปี {targetYear} แล้ว ({granted.length.toLocaleString('th-TH')})
          </button>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input type="text" placeholder="ค้นหารหัส / ชื่อศูนย์ / จังหวัด..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-base sm:text-sm" />
        </div>
      </div>

      {innerTab === 'pending' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <button type="button" onClick={toggleAll} className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-slate-700 hover:text-blue-700">
              {allSelected ? <CheckSquare className="h-4 w-4 text-blue-600" /> : <Square className="h-4 w-4" />}
              <span>เลือกทั้งหมด ({pendingRows.length.toLocaleString('th-TH')} ศูนย์)</span>
            </button>
            {!readOnly && (
              <button type="button" disabled={saving || selectedCodes.length === 0} onClick={handleGrantSelected} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                <span>เปิดสิทธิ์สมัครปี {targetYear} ({selectedCodes.length.toLocaleString('th-TH')})</span>
              </button>
            )}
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
              <p className="mt-1 text-[11px] font-semibold text-amber-900">ขึ้นทะเบียนวันที่ {c.establishedDateIso ? formatThaiDate(c.establishedDateIso, true) : 'ไม่ระบุ'} (หลังวันตัดรอบ {effectiveCutoff ? formatThaiDate(effectiveCutoff, true) : '-'})</p>
            </div>
          ))}
        </div>
      )}

      {innerTab === 'approved' && (
        granted.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">ยังไม่มีศูนย์ที่ได้รับอนุมัติสิทธิ์ในปี {targetYear}</p>
        ) : (
          <>
            {!readOnly && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200/80 bg-rose-50/40 px-4 py-3">
                <button type="button" onClick={toggleAllApproved} className="inline-flex min-h-10 items-center gap-2 text-sm font-bold text-slate-700 hover:text-rose-700">
                  {allApprovedSelected ? <CheckSquare className="h-4 w-4 text-rose-600" /> : <Square className="h-4 w-4" />}
                  <span>เลือกทั้งหมด ({filteredGranted.length.toLocaleString('th-TH')} ศูนย์)</span>
                </button>
                <button
                  type="button"
                  disabled={revokingBulk || selectedApprovedRows.length === 0}
                  onClick={handleRevokeSelected}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {revokingBulk ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  <span>ยกเลิกสิทธิ์ที่เลือก ({selectedApprovedRows.length.toLocaleString('th-TH')})</span>
                </button>
              </div>
            )}
            {filteredGranted.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">ไม่พบศูนย์ที่อนุมัติแล้วตามคำค้นหา</p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredGranted.map((g) => {
                  const isChecked = Boolean(selectedApproved[g.unit_code]);
                  return (
                    <div
                      key={g.id}
                      onClick={() => { if (!readOnly) setSelectedApproved((p) => ({ ...p, [g.unit_code]: !p[g.unit_code] })); }}
                      className={`rounded-xl border p-3.5 text-xs transition ${!readOnly ? 'cursor-pointer' : ''} ${isChecked ? 'border-rose-400 bg-rose-50/50' : 'border-emerald-200 bg-emerald-50/40 hover:border-emerald-300'}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold text-slate-900">
                          {!readOnly && <input type="checkbox" checked={isChecked} onChange={() => {}} className="h-4 w-4 rounded" />}
                          <span>{g.unit_code}</span>
                        </div>
                        <span className="font-bold text-emerald-700">อนุมัติ • {g.grade} ({Number.isInteger(Number(g.score)) ? g.score : Number(g.score).toFixed(2)})</span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t border-emerald-100 pt-1.5">
                        <span className="truncate text-slate-600">{centerLocMap.get(String(g.unit_code || '').trim().toUpperCase()) || '-'}</span>
                        {!readOnly && (
                          <button
                            type="button"
                            disabled={revokingCode === g.unit_code || revokingBulk}
                            title="ยกเลิกสิทธิ์"
                            aria-label="ยกเลิกสิทธิ์"
                            onClick={(e) => { e.stopPropagation(); handleRevoke(g.unit_code); }}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                          >
                            {revokingCode === g.unit_code ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
