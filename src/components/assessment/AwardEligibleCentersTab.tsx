'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckSquare, Square, Search, ShieldCheck, Trash2, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';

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
  raw_year: string | null;
}

interface GrantedRow {
  id: string;
  unit_code: string;
  year: string;
  grade: string;
  score: number;
}

export function AwardEligibleCentersTab({ targetYear }: { targetYear: string }) {
  const { toast } = useFeedback();
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [granted, setGranted] = useState<GrantedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [centerLocMap, setCenterLocMap] = useState<Map<string, string>>(new Map());

  const [innerTab, setInnerTab] = useState<'pending' | 'approved'>('pending');
  const [filterYear, setFilterYear] = useState<string>(targetYear);
  const [filterGrade, setFilterGrade] = useState<string>('A');
  const [minScore, setMinScore] = useState<number>(81);
  const [search, setSearch] = useState('');
  const [appliedFilter, setAppliedFilter] = useState({ year: targetYear, grade: 'A', minScore: 81, search: '' });
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const grantYear = appliedFilter.year !== 'all' ? appliedFilter.year : targetYear;

  const loadData = useCallback(async (yrFilter = appliedFilter.year) => {
    setLoading(true);
    try {
      const activeGrantYear = yrFilter !== 'all' ? yrFilter : targetYear;
      let assQuery = supabase
        .from('mediation_center_assessments')
        .select('id, center_id, center_code, center_name, province, district, subdistrict, fiscal_year, grade_tier, raw_data')
        .eq('assessment_type', 'annual')
        .ilike('center_code', 'ศกช.%');
      if (yrFilter !== 'all') {
        assQuery = assQuery.eq('fiscal_year', yrFilter);
      }

      const [p0, p1, p2, { data: grRows }, ...centerPages] = await Promise.all([
        assQuery.range(0, 999),
        assQuery.range(1000, 1999),
        assQuery.range(2000, 2999),
        supabase
          .from('mediation_center_grades')
          .select('id, unit_code, year, grade, score')
          .eq('year', activeGrantYear)
          .order('unit_code', { ascending: true }),
        supabase.from('mediation_centers').select('center_code, order_no, order_year, termination_order_no, termination_order_year, subdistrict, district, province').range(0, 999),
        supabase.from('mediation_centers').select('center_code, order_no, order_year, termination_order_no, termination_order_year, subdistrict, district, province').range(1000, 1999),
        supabase.from('mediation_centers').select('center_code, order_no, order_year, termination_order_no, termination_order_year, subdistrict, district, province').range(2000, 2999),
        supabase.from('mediation_centers').select('center_code, order_no, order_year, termination_order_no, termination_order_year, subdistrict, district, province').range(3000, 3999),
      ]);

      const assRows = [...(p0.data || []), ...(p1.data || []), ...(p2.data || [])];
      const activeCenters = centerPages.flatMap((p) => p.data || []);

      const locMap = new Map<string, string>();
      activeCenters.forEach((c: { center_code?: string; subdistrict?: string; district?: string; province?: string }) => {
        const code = String(c.center_code || '').trim().toUpperCase();
        if (!code) return;
        const loc = c.province === 'กรุงเทพมหานคร'
          ? `แขวง${c.subdistrict || '-'} เขต${c.district || '-'} กรุงเทพมหานคร`
          : `ต.${c.subdistrict || '-'} อ.${c.district || '-'} จ.${c.province || '-'}`;
        locMap.set(code, loc);
      });
      setCenterLocMap(locMap);

      const hasVal = (v?: string | null) => {
        const s = String(v || '').trim();
        return s.length > 0 && s !== '-';
      };
      const activeCodeSet = new Set(
        activeCenters
          .filter((c) => hasVal(c.order_no) && hasVal(c.order_year) && !hasVal(c.termination_order_no) && !hasVal(c.termination_order_year))
          .map((c) => String(c.center_code || '').trim().toUpperCase())
          .filter(Boolean)
      );

      const mapped: CandidateRow[] = (assRows || [])
        .filter((r) => activeCodeSet.has(String(r.center_code || '').trim().toUpperCase()))
        .map((r) => {
        const raw = (r.raw_data || {}) as Record<string, any>;
        const m = String(raw.round || raw.assessed_at || '').match(/(25\d{2}|20\d{2})/);
        const rawYear = m ? (Number(m[1]) < 2400 ? String(Number(m[1]) + 543) : m[1]) : null;
        return {
          id: r.id,
          center_code: (r.center_code || '').trim(),
          center_name: r.center_name || '-',
          province: r.province || '',
          district: r.district || '',
          subdistrict: r.subdistrict || '',
          fiscal_year: r.fiscal_year,
          grade_tier: r.grade_tier || '-',
          score: Number(raw.total_score ?? 0),
          raw_year: rawYear,
        };
      });

      setCandidates(mapped);
      setGranted((grRows as GrantedRow[]) || []);
    } finally {
      setLoading(false);
    }
  }, [targetYear]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const grantedSet = useMemo(() => new Set(granted.map((g) => g.unit_code.toUpperCase())), [granted]);

  const filtered = useMemo(() => {
    const q = appliedFilter.search.trim().toLowerCase();
    return candidates.filter((c) => {
      const yr = c.fiscal_year || c.raw_year;
      if (appliedFilter.year !== 'all' && (!yr || !String(yr).includes(appliedFilter.year))) return false;
      if (appliedFilter.grade === 'A' && !c.grade_tier.toUpperCase().includes('A') && !c.grade_tier.includes('ดีเด่น')) return false;
      if (appliedFilter.grade === 'B' && !c.grade_tier.toUpperCase().includes('B') && !c.grade_tier.includes('ดีมาก')) return false;
      if (appliedFilter.grade === 'C' && !c.grade_tier.toUpperCase().includes('C')) return false;
      if (appliedFilter.grade === 'D' && !c.grade_tier.toUpperCase().includes('D') && !c.grade_tier.includes('พอใช้')) return false;
      if (appliedFilter.grade === 'E' && !c.grade_tier.toUpperCase().includes('E') && !c.grade_tier.includes('ปรับปรุง')) return false;
      if (q && !c.center_code.toLowerCase().includes(q) && !c.center_name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [candidates, appliedFilter]);

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedFilter({ year: filterYear, grade: filterGrade, minScore, search });
    setSelected({});
    loadData(filterYear);
  };

  const pendingRows = useMemo(
    () => filtered.filter((c) => !grantedSet.has(c.center_code.toUpperCase())),
    [filtered, grantedSet]
  );

  const selectedCodes = useMemo(
    () => pendingRows.filter((c) => selected[c.center_code]),
    [pendingRows, selected]
  );

  const allFilteredSelected = pendingRows.length > 0 && selectedCodes.length === pendingRows.length;

  const toggleAll = () => {
    if (allFilteredSelected) {
      setSelected({});
    } else {
      const next: Record<string, boolean> = {};
      pendingRows.forEach((c) => { next[c.center_code] = true; });
      setSelected(next);
    }
  };

  const handleGrantSelected = async () => {
    if (selectedCodes.length === 0) return;
    setSaving(true);
    try {
      const uniqueMap = new Map<string, CandidateRow>();
      selectedCodes.forEach((c) => uniqueMap.set(c.center_code.toUpperCase(), c));
      const payload = Array.from(uniqueMap.values()).map((c) => ({
        unit_code: c.center_code.toUpperCase(),
        year: grantYear,
        grade: c.grade_tier,
        score: c.score,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase
        .from('mediation_center_grades')
        .upsert(payload, { onConflict: 'unit_code,year' });
      if (error) {
        toast(error.message, 'error');
        return;
      }
      toast(`เปิดสิทธิ์ยื่นสมัครปี ${grantYear} ให้ ${payload.length} ศูนย์เรียบร้อยแล้ว`);
      setSelected({});
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (unitCode: string) => {
    const { error } = await supabase
      .from('mediation_center_grades')
      .delete()
      .eq('unit_code', unitCode)
      .eq('year', grantYear);
    if (error) toast(error.message, 'error');
    else {
      toast(`ยกเลิกสิทธิ์ ${unitCode} ปี ${grantYear} แล้ว`);
      loadData();
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleApplyFilter} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="ค้นหารหัส / ชื่อศูนย์..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm"
          />
        </div>
        <select aria-label="กรองปีประเมิน" value={filterYear} onChange={(e) => setFilterYear(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
          <option value="all">ทุกปีประเมิน</option>
          <option value="2569">ปี 2569</option>
          <option value="2568">ปี 2568</option>
          <option value="2567">ปี 2567</option>
        </select>
        <select aria-label="กรองระดับเกรด" value={filterGrade} onChange={(e) => setFilterGrade(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
          <option value="A">ระดับดีเด่น A</option>
          <option value="B">ระดับดีมาก B</option>
          <option value="C">ระดับดี C</option>
          <option value="D">ระดับพอใช้ D</option>
          <option value="E">ระดับปรับปรุง E</option>
          <option value="all">ทุกระดับเกรด</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
        >
          <Search className="h-4 w-4" />
          <span>ค้นหา</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setInnerTab('pending')}
          className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
            innerTab === 'pending' ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          รอคัดกรอง / ยังไม่อนุมัติ ({pendingRows.length})
        </button>
        <button
          type="button"
          onClick={() => setInnerTab('approved')}
          className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
            innerTab === 'approved' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          อนุมัติสิทธิ์ปี {grantYear} แล้ว ({granted.length})
        </button>
      </div>

      {innerTab === 'pending' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
            <button type="button" onClick={toggleAll} className="inline-flex items-center gap-2 text-sm font-bold text-slate-700 hover:text-blue-700">
              {allFilteredSelected ? <CheckSquare className="h-4 w-4 text-blue-600" /> : <Square className="h-4 w-4" />}
              <span>เลือกทั้งหมดที่กรอง ({pendingRows.length} ศูนย์)</span>
            </button>
            <button
              type="button"
              disabled={saving || selectedCodes.length === 0}
              onClick={handleGrantSelected}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              <span>เปิดสิทธิ์ยื่นสมัคร ({selectedCodes.length})</span>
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
                  <div
                    key={c.id}
                    onClick={() => setSelected((p) => ({ ...p, [c.center_code]: !p[c.center_code] }))}
                    className={`cursor-pointer rounded-xl border p-3.5 text-xs transition ${
                      isChecked ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-slate-900">
                        <input type="checkbox" checked={isChecked} onChange={() => {}} className="h-4 w-4 rounded" />
                        <span>{c.center_code}</span>
                      </div>
                      <span className="font-bold text-emerald-700">
                        ปี {c.fiscal_year || c.raw_year || '-'} • {c.grade_tier} ({c.score})
                      </span>
                    </div>
                    <p className="mt-1 truncate text-slate-600">{formatThaiArea(c.subdistrict, c.district, c.province, true)}</p>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        granted.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">ยังไม่มีศูนย์ที่ได้รับอนุมัติสิทธิ์ในปี {grantYear}</p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {granted.map((g) => (
              <div key={g.id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-slate-900">{g.unit_code}</span>
                  <span className="font-bold text-emerald-700">อนุมัติ • {g.grade} ({g.score})</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-emerald-100 pt-1.5">
                  <span className="truncate text-slate-600">
                    {centerLocMap.get(String(g.unit_code || '').trim().toUpperCase()) || '-'}
                  </span>
                  <button
                    type="button"
                    title="ยกเลิกสิทธิ์"
                    aria-label="ยกเลิกสิทธิ์"
                    onClick={() => handleRevoke(g.unit_code)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                  >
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
