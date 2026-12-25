'use client';

import React from 'react';
import { Award, Building2, CheckCircle2, Clock, Download, Printer } from 'lucide-react';
import { formatProvinceLabel } from '@/config/provinces';
import type { AnnualAssessmentSummary } from '@/types/staffCenters';
import { downloadCsv } from '@/utils/csvHelper';
import { formatPercentClean, openAnnualAssessmentSummaryPrint } from '@/utils/annualSummaryPrint';

interface Props {
  summary: AnnualAssessmentSummary;
  fiscalYear: string;
  provinceFilter: string;
  onSelectGrade: (gradeLabel: string) => void;
  onSelectProvince: (prov: string) => void;
  onOpenUnevaluated: () => void;
}

export function AnnualAssessmentSummaryPanel({
  summary,
  fiscalYear,
  provinceFilter,
  onSelectGrade,
  onSelectProvince,
  onOpenUnevaluated,
}: Props) {
  const progressPct = formatPercentClean(summary.evaluatedActiveCenters, summary.registeredCenters);

  const handleExportSummaryCsv = () => {
    downloadCsv(
      `สรุปผลประเมินประจำปี_${fiscalYear || 'all'}.csv`,
      ['จังหวัด', 'ศูนย์ขึ้นทะเบียน', 'ประเมินแล้ว', 'ยังรอประเมิน', 'ระดับดีเด่น A', 'ระดับดีมาก B', 'ระดับดี C', 'ระดับพอใช้ D', 'ระดับต้องพัฒนา E', 'ไม่พร้อมรับการประเมิน', 'ร้อยละความคืบหน้า'],
      summary.provinceBreakdown.map((r) => [
        r.province,
        r.registered_count,
        r.evaluated_count,
        r.pending_count,
        r.grade_a,
        r.grade_b,
        r.grade_c,
        r.grade_d,
        r.grade_e,
        r.other_count,
        formatPercentClean(r.evaluated_count, r.registered_count),
      ])
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
            <Building2 className="h-4 w-4 text-blue-600" />
            <span>{fiscalYear ? `เป้าหมายประเมินปี ${fiscalYear}` : 'ศูนย์ขึ้นทะเบียนทั้งหมด'}</span>
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">{summary.registeredCenters.toLocaleString('th-TH')}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {fiscalYear && ((summary.newCentersExcluded || 0) > 0 || (summary.yutiExcludedCenters || 0) > 0)
              ? [
                  (summary.newCentersExcluded || 0) > 0
                    ? `ไม่รวมตั้งใหม่ปี ${fiscalYear} (${(summary.newCentersExcluded || 0).toLocaleString('th-TH')} แห่ง)`
                    : '',
                  (summary.yutiExcludedCenters || 0) > 0
                    ? `แจ้งยุติ ${(summary.yutiExcludedCenters || 0).toLocaleString('th-TH')} แห่ง`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' • ')
              : 'เฉพาะศูนย์ที่ขึ้นทะเบียนก่อนปีประเมิน'}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-800"><CheckCircle2 className="h-4 w-4" /><span>ประเมินแล้วในปี {fiscalYear || 'ที่เลือก'}</span></div>
          <p className="mt-1.5 text-2xl font-bold text-emerald-950">{summary.evaluatedActiveCenters.toLocaleString('th-TH')} <span className="text-sm font-bold text-emerald-700">({progressPct})</span></p>
          <p className="mt-0.5 text-[11px] text-emerald-800">ผ่านเกณฑ์ A–D รวม {summary.passedCount.toLocaleString('th-TH')} แห่ง</p>
        </div>

        <button type="button" onClick={onOpenUnevaluated} className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 text-left transition hover:border-amber-400">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900"><Clock className="h-4 w-4" /><span>ยังรอประเมินในปีนี้</span></div>
          <p className="mt-1.5 text-2xl font-bold text-amber-950">{summary.pendingActiveCenters.toLocaleString('th-TH')}</p>
          <p className="mt-0.5 text-[11px] font-semibold text-amber-800 underline">คลิกดูรายชื่อศูนย์เพื่อตามบันทึกคะแนน</p>
        </button>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-800"><Award className="h-4 w-4" /><span>ต้องพัฒนา / ไม่พร้อมประเมิน</span></div>
          <p className="mt-1.5 text-2xl font-bold text-indigo-950">{(summary.needsImprovementCount + summary.notReadyCount).toLocaleString('th-TH')}</p>
          <p className="mt-0.5 text-[11px] text-indigo-800">ระดับ E {summary.needsImprovementCount.toLocaleString('th-TH')} • ไม่พร้อม {summary.notReadyCount.toLocaleString('th-TH')}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">สัดส่วนระดับผลการประเมินประจำปี {fiscalYear ? `พ.ศ. ${fiscalYear}` : ''}</h2>
            <p className="text-xs text-slate-500">คลิกที่การ์ดระดับคะแนนเพื่อเปิดดูรายชื่อศูนย์ในระดับนั้น</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleExportSummaryCsv} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              <Download className="h-3.5 w-3.5 text-blue-600" /><span>ส่งออกตารางสรุปรายจังหวัด (CSV)</span>
            </button>
            <button type="button" onClick={() => openAnnualAssessmentSummaryPrint(summary, fiscalYear, provinceFilter)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700">
              <Printer className="h-3.5 w-3.5" /><span>พิมพ์รายงานสรุปประจำปี (PDF)</span>
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {summary.gradeBreakdown.length === 0 ? (
            <p className="col-span-full py-4 text-center text-xs text-slate-500">ยังไม่มีข้อมูลผลประเมินในปีงบประมาณที่เลือก</p>
          ) : (
            summary.gradeBreakdown.map((g) => (
              <button
                key={g.grade}
                type="button"
                onClick={() => onSelectGrade(g.grade)}
                className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-left transition hover:border-blue-400 hover:bg-blue-50/50"
              >
                <span className="block truncate text-xs font-bold text-slate-700">{g.grade}</span>
                <span className="mt-1 block text-xl font-bold text-slate-900">{g.count.toLocaleString('th-TH')}</span>
                <span className="text-[11px] text-slate-500">{formatPercentClean(g.count, summary.totalAssessmentRecords)} ของผลประเมิน</span>
              </button>
            ))
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 id="prov-summary-caption" className="mb-3 text-sm font-bold text-slate-900">
          ตารางรวบรวมและสรุปผลประเมินประจำปีแยกตามจังหวัด ({summary.provinceBreakdown.length.toLocaleString('th-TH')} จังหวัด)
        </h3>

        <div className="space-y-2 md:hidden">
          {summary.provinceBreakdown.map((r) => (
            <div key={r.province} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex items-center justify-between font-bold text-slate-900">
                <span>{formatProvinceLabel(r.province)}</span>
                <span className="text-blue-700">{formatPercentClean(r.evaluated_count, r.registered_count)}</span>
              </div>
              <p className="mt-1 text-slate-600">
                ขึ้นทะเบียน {r.registered_count.toLocaleString('th-TH')} • ประเมินแล้ว {r.evaluated_count.toLocaleString('th-TH')} • รอประเมิน {r.pending_count.toLocaleString('th-TH')}
              </p>
              <p className="mt-1 font-semibold text-slate-800">
                A: {r.grade_a.toLocaleString('th-TH')} | B: {r.grade_b.toLocaleString('th-TH')} | C: {r.grade_c.toLocaleString('th-TH')} | D: {r.grade_d.toLocaleString('th-TH')} | E: {r.grade_e.toLocaleString('th-TH')}
              </p>
            </div>
          ))}
        </div>

        <div tabIndex={0} role="region" aria-labelledby="prov-summary-caption" className="hidden max-h-[460px] overflow-auto rounded-xl border border-slate-200 md:block">
          <table className="w-full border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-800">
              <tr>
                <th className="border-b border-slate-200 px-3 py-2.5 text-left">จังหวัด</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right">ขึ้นทะเบียน</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right">ประเมินแล้ว</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right">รอประเมิน</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right text-emerald-800">A</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right text-blue-800">B</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right text-indigo-800">C</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right text-slate-700">D</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right text-rose-700">E</th>
                <th className="border-b border-slate-200 px-2.5 py-2.5 text-right">ไม่พร้อม</th>
                <th className="border-b border-slate-200 px-3 py-2.5 text-right">ความคืบหน้า</th>
              </tr>
            </thead>
            <tbody>
              {summary.provinceBreakdown.map((r) => (
                <tr key={r.province} className="hover:bg-blue-50/40">
                  <th scope="row" className="border-b border-slate-100 bg-white px-3 py-2 text-left font-bold text-slate-900">
                    <button type="button" onClick={() => onSelectProvince(r.province)} className="text-left text-blue-700 hover:underline">
                      {formatProvinceLabel(r.province)}
                    </button>
                  </th>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right font-semibold">{r.registered_count.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right font-semibold text-emerald-700">{r.evaluated_count.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right font-semibold text-amber-700">{r.pending_count.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right">{r.grade_a.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right">{r.grade_b.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right">{r.grade_c.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right">{r.grade_d.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right text-rose-700">{r.grade_e.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-2.5 py-2 text-right">{r.other_count.toLocaleString('th-TH')}</td>
                  <td className="border-b border-slate-100 px-3 py-2 text-right font-bold">{formatPercentClean(r.evaluated_count, r.registered_count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
