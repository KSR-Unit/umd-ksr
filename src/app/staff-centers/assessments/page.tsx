'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BarChart3, ChevronRight, Clock, Download, FileCheck2, ListChecks, RefreshCw } from 'lucide-react';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';
import { DEFAULT_GRADE_TIERS } from '@/config/centerStandards';
import { useAuth } from '@/context/AuthContext';
import type { AnnualAssessmentSummary, CenterAssessment, GradeTierRule, MasterCenter } from '@/types/staffCenters';
import {
  fetchAllAssessmentsPage,
  fetchAnnualAssessmentSummary,
  fetchUnevaluatedAnnualCenters,
} from '@/services/staffCentersService';
import { fetchRegistrySettings, getCurrentThaiFiscalYear, getDynamicFiscalYears } from '@/services/registrySettingsService';
import { AnnualAssessmentSummaryPanel } from '@/components/staff-centers/AnnualAssessmentSummaryPanel';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { downloadCsv } from '@/utils/csvHelper';
import { formatThaiArea } from '@/utils/formatThaiArea';

const PAGE_SIZE = 20;

export default function StaffAssessmentsPage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [type, setType] = useState<'establishment' | 'annual'>('annual');
  const [annualMode, setAnnualMode] = useState<'summary' | 'list' | 'unevaluated'>('summary');
  const [rows, setRows] = useState<CenterAssessment[]>([]);
  const [missingRows, setMissingRows] = useState<MasterCenter[]>([]);
  const [annualSummary, setAnnualSummary] = useState<AnnualAssessmentSummary | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [province, setProvince] = useState('');
  const [fiscalYear, setFiscalYear] = useState(() => String(getCurrentThaiFiscalYear() - 1));
  const [grade, setGrade] = useState('');
  const [gradeOptions, setGradeOptions] = useState<GradeTierRule[]>(DEFAULT_GRADE_TIERS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const effectiveProvince = profile?.role === 'subadmin' ? profile.province || '' : province;
  const fiscalYears = useMemo(() => getDynamicFiscalYears(), []);

  useEffect(() => {
    fetchRegistrySettings()
      .then((s) => { if (s.grade_tiers.length > 0) setGradeOptions(s.grade_tiers); })
      .catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      if (type === 'annual' && annualMode === 'summary') {
        const sum = await fetchAnnualAssessmentSummary(fiscalYear, effectiveProvince);
        setAnnualSummary(sum);
      } else if (type === 'annual' && annualMode === 'unevaluated') {
        const targetYear = fiscalYear || fiscalYears[0];
        const res = await fetchUnevaluatedAnnualCenters({
          fiscalYear: targetYear,
          province: effectiveProvince,
          search: searchTerm,
          page,
          pageSize: PAGE_SIZE,
        });
        setMissingRows(res.rows);
        setTotalItems(res.count);
      } else {
        const res = await fetchAllAssessmentsPage({
          page,
          pageSize: PAGE_SIZE,
          type,
          fiscalYear,
          province: effectiveProvince,
          grade,
          search: searchTerm,
        });
        setRows(res.rows);
        setTotalItems(res.count);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'โหลดผลประเมินไม่สำเร็จ';
      setLoadError(msg);
      setMissingRows([]);
      setRows([]);
      setTotalItems(0);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [type, annualMode, page, fiscalYear, fiscalYears, effectiveProvince, grade, searchTerm, toast]);

  useEffect(() => { loadData(); }, [loadData]);

  if (!profile) return null;

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      if (type === 'annual' && annualMode === 'unevaluated') {
        const targetYear = fiscalYear || fiscalYears[0];
        const res = await fetchUnevaluatedAnnualCenters({
          fiscalYear: targetYear,
          province: effectiveProvince,
          search: searchTerm,
          page: 1,
          pageSize: 3500,
        });
        downloadCsv(
          `ศูนย์รอประเมินประจำปี_${targetYear}.csv`,
          ['รหัสศูนย์', 'ชื่อศูนย์', 'ตำบล/แขวง', 'อำเภอ/เขต', 'จังหวัด', 'เบอร์โทรศัพท์', 'เลขคำสั่งตั้งศูนย์'],
          res.rows.map((c) => [c.center_code, c.name, c.subdistrict || '', c.district || '', c.province || '', c.phone || '', c.order_no ? `${c.order_no}/${c.order_year || ''}` : ''])
        );
        toast(`ส่งออกศูนย์ที่ยังรอประเมิน ${res.rows.length.toLocaleString('th-TH')} ศูนย์แล้ว`);
        return;
      }
      const res = await fetchAllAssessmentsPage({
        page: 1,
        pageSize: 3500,
        type,
        fiscalYear,
        province: effectiveProvince,
        grade,
        search: searchTerm,
      });
      downloadCsv(
        `ผลประเมิน_${type}_${fiscalYear || 'all'}.csv`,
        ['รหัสศูนย์', 'ชื่อศูนย์', 'อำเภอ/เขต', 'จังหวัด', 'ประเภทการประเมิน', 'ปีงบประมาณ', 'ระดับผลประเมิน', 'รายละเอียดผลคะแนน'],
        res.rows.map((a) => [
          a.center_code || '',
          a.center_name || '',
          a.district || '',
          a.province || '',
          a.assessment_type === 'establishment' ? 'ตรวจตั้งครั้งแรก' : 'ประเมินประจำปี',
          a.fiscal_year || '',
          a.grade_tier || '',
          a.assessment_result || '',
        ])
      );
      toast(`ส่งออกผลประเมิน ${res.rows.length.toLocaleString('th-TH')} รายการเรียบร้อยแล้ว`);
    } catch {
      toast('ส่งออกไฟล์ไม่สำเร็จ', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">การประเมินศูนย์</h1>
        <p className="text-sm text-slate-600">สรุปรวบรวมผลประเมินมาตรฐานประจำปีรายจังหวัด รายชื่อศูนย์ที่ยังรอประเมิน และประวัติผลตรวจตั้งศูนย์ครั้งแรก</p>
      </div>

      <div role="tablist" aria-label="ประเภทการตรวจประเมิน" className="tablist-scroller border-b border-slate-200">
        <button type="button" role="tab" aria-selected={type === 'annual'} onClick={() => { setType('annual'); setPage(1); }} className={`border-b-2 px-4 py-2.5 text-sm font-bold ${type === 'annual' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>ประเมินมาตรฐานประจำปี (รวบรวมสรุปผล)</button>
        <button type="button" role="tab" aria-selected={type === 'establishment'} onClick={() => { setType('establishment'); setPage(1); }} className={`border-b-2 px-4 py-2.5 text-sm font-bold ${type === 'establishment' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>ประเมินตรวจตั้งครั้งแรก</button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        <select aria-label="กรองปีงบประมาณ" value={fiscalYear} onChange={(e) => { setFiscalYear(e.target.value); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
          <option value="">ทุกปีงบประมาณ</option>
          {fiscalYears.map((y) => <option key={y} value={y}>ปีงบประมาณ {y}</option>)}
        </select>
        {profile.role === 'admin' && (
          <select aria-label="กรองจังหวัด" value={province} onChange={(e) => { setProvince(e.target.value); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
            <option value="">ทุกจังหวัด</option>
            {THAI_PROVINCES.map((p) => <option key={p} value={p}>{formatProvinceLabel(p)}</option>)}
          </select>
        )}

        {type === 'annual' && (
          <div className="flex flex-wrap gap-1.5 sm:ml-auto">
            <button type="button" onClick={() => { setAnnualMode('summary'); setPage(1); }} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${annualMode === 'summary' ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}>
              <BarChart3 className="h-3.5 w-3.5" /><span>สรุปภาพรวมประจำปี</span>
            </button>
            <button type="button" onClick={() => { setAnnualMode('list'); setPage(1); }} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${annualMode === 'list' ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}>
              <ListChecks className="h-3.5 w-3.5" /><span>รายชื่อศูนย์ที่ประเมินแล้ว</span>
            </button>
            <button type="button" onClick={() => { if (!fiscalYear) setFiscalYear(fiscalYears[0]); setAnnualMode('unevaluated'); setPage(1); }} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${annualMode === 'unevaluated' ? 'bg-amber-600 text-white' : 'border border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'}`}>
              <Clock className="h-3.5 w-3.5" /><span>ศูนย์ที่ยังรอประเมินปีนี้</span>
            </button>
          </div>
        )}
      </div>

      {type === 'annual' && annualMode === 'summary' ? (
        loading || !annualSummary ? (
          <RlpdLoadingIndicator message="กำลังรวบรวมสรุปผลประเมินประจำปี..." />
        ) : (
          <AnnualAssessmentSummaryPanel
            summary={annualSummary}
            fiscalYear={fiscalYear}
            provinceFilter={effectiveProvince}
            onSelectGrade={(g) => { setGrade(g); setAnnualMode('list'); setPage(1); }}
            onSelectProvince={(p) => { if (profile.role === 'admin') setProvince(p); setAnnualMode('list'); setPage(1); }}
            onOpenUnevaluated={() => { if (!fiscalYear) setFiscalYear(fiscalYears[0]); setAnnualMode('unevaluated'); setPage(1); }}
          />
        )
      ) : (
        <>
          <SearchToolbar value={searchTerm} onChange={(v) => { setSearchTerm(v); setPage(1); }} placeholder="ค้นหาชื่อศูนย์ รหัสศูนย์ อำเภอ..." totalCount={totalItems} unitLabel="รายการ" />

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            {annualMode !== 'unevaluated' && (
              <select aria-label="กรองระดับผลประเมิน" value={grade} onChange={(e) => { setGrade(e.target.value); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
                <option value="">ทุกระดับผลประเมิน</option>
                {gradeOptions.map((g) => <option key={g.label} value={g.label}>{g.label}</option>)}
                <option value="ไม่พร้อมรับการประเมิน">ไม่พร้อมรับการประเมิน</option>
                <option value="ยุติ">ยุติ</option>
              </select>
            )}
            <button type="button" disabled={exporting || totalItems === 0} onClick={handleExportCsv} className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              <Download className="h-3.5 w-3.5 text-blue-600" />
              <span>{exporting ? 'กำลังส่งออก...' : 'ส่งออก CSV'}</span>
            </button>
          </div>

          {loading ? (
            <RlpdLoadingIndicator message="กำลังโหลดรายการ..." />
          ) : loadError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 py-12 text-center text-sm text-rose-800">
              <AlertTriangle className="mx-auto h-9 w-9 text-rose-500" aria-hidden="true" />
              <p className="mt-2 font-bold">โหลดข้อมูลไม่สำเร็จ: {loadError}</p>
              <button
                type="button"
                onClick={loadData}
                className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ลองโหลดใหม่</span>
              </button>
            </div>
          ) : type === 'annual' && annualMode === 'unevaluated' ? (
            missingRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-emerald-300 bg-white py-14 text-center text-sm text-emerald-800">
                <FileCheck2 className="mx-auto h-10 w-10 text-emerald-500" />
                <p className="mt-2 font-bold">ครบทุกศูนย์แล้ว ไม่พบศูนย์ที่ค้างการประเมินในปีงบประมาณ {fiscalYear}</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {missingRows.map((c) => (
                  <div key={c.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-white p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-blue-700">{c.center_code}</span>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">ยังไม่มีผลประเมินปี {fiscalYear}</span>
                      </div>
                      <p className="font-bold text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">{formatThaiArea(c.subdistrict, c.district, c.province)}</p>
                    </div>
                    <Link href={`/staff-centers/${c.id}?tab=assessments`} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700">
                      <span>บันทึกประเมินประจำปี</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                ))}
              </div>
            )
          ) : rows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-sm text-slate-500">
              <FileCheck2 className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
              <p className="mt-2 font-semibold text-slate-700">ไม่พบผลการประเมินตามเงื่อนไข</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {rows.map((a) => (
                <div key={a.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-blue-700">{a.center_code || '-'}</span>
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-800">{a.grade_tier || '-'}</span>
                      {a.fiscal_year && <span className="text-xs font-semibold text-slate-500">ปี {a.fiscal_year}</span>}
                    </div>
                    <p className="font-bold text-slate-900">{a.center_name || '-'}</p>
                    <p className="text-xs text-slate-500">
                      {a.province === 'กรุงเทพมหานคร' ? `เขต${a.district || '-'} กรุงเทพมหานคร` : `อ.${a.district || '-'} ${formatProvinceLabel(a.province)}`} {a.assessment_result ? `• ${a.assessment_result}` : ''}
                    </p>
                  </div>
                  {a.center_id && (
                    <Link href={`/staff-centers/${a.center_id}`} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                      <span>แฟ้มศูนย์</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}

          <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(totalItems / PAGE_SIZE))} onChange={setPage} />
        </>
      )}
    </div>
  );
}
