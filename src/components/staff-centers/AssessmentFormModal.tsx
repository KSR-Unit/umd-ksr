'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Save, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ANNUAL_DOMAINS, ESTABLISHMENT_DOMAINS, computeGradeTier } from '@/config/centerStandards';
import type { CenterAssessment, MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';

interface AssessmentFormModalProps {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  defaultType: 'establishment' | 'annual';
  onSave: (payload: Partial<CenterAssessment>) => Promise<void>;
}

function formatScore(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
}

export function AssessmentFormModal({ open, onClose, center, defaultType, onSave }: AssessmentFormModalProps) {
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear() + 543));
  const [note, setNote] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const domains = defaultType === 'establishment' ? ESTABLISHMENT_DOMAINS : ANNUAL_DOMAINS;

  useEffect(() => {
    if (!open) return;
    setScores({});
    setNote('');
    setFiscalYear(String(new Date().getFullYear() + 543));
  }, [open, defaultType]);

  const calc = useMemo(() => {
    const domainResults = domains.map((d) => {
      const rawSum = d.indicators.reduce((acc, ind) => acc + (scores[ind.code] ?? 0), 0);
      const maxSum = d.indicators.reduce((acc, ind) => acc + ind.maxScore, 0) || 1;
      const weighted = (rawSum * d.weight) / maxSum;
      return { id: d.id, title: d.title, weight: d.weight, rawSum, maxSum, weighted };
    });
    const weightedTotal = domainResults.reduce((acc, r) => acc + r.weighted, 0);
    const passed = weightedTotal > 50;
    const gradeTier = computeGradeTier(weightedTotal);
    return { domainResults, weightedTotal, passed, gradeTier };
  }, [domains, scores]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const summary = `คะแนนถ่วงน้ำหนักรวม ${formatScore(calc.weightedTotal)} คะแนน (${calc.passed ? 'ผ่านเกณฑ์ > 50%' : 'ไม่ผ่านเกณฑ์'})`;
      await onSave({
        center_id: center.id,
        legacy_center_key: center.legacy_rowkey,
        center_code: center.center_code,
        center_name: center.name,
        province: center.province,
        district: center.district,
        subdistrict: center.subdistrict,
        assessment_type: defaultType,
        fiscal_year: fiscalYear,
        grade_tier: calc.gradeTier,
        assessment_result: note.trim() ? `${summary} — ${note.trim()}` : summary,
        raw_data: {
          weighted_total: Number(calc.weightedTotal.toFixed(2)),
          passed: calc.passed,
          grade_tier: calc.gradeTier,
          domain_results: calc.domainResults,
          scores,
        },
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={defaultType === 'establishment' ? 'แบบตรวจมาตรฐานก่อนขึ้นทะเบียนศูนย์ฯ' : 'แบบประเมินมาตรฐานศูนย์ฯ ประจำปี'}
      subtitle={`${center.name} • ${defaultType === 'establishment' ? '3 ด้าน 8 ตัวชี้วัด' : '4 ด้าน 28 ตัวชี้วัด'} (ค่าน้ำหนักรวม 100 คะแนน)`}
      maxWidthClass="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <label htmlFor="as-yr" className="text-sm font-semibold text-slate-800">ปีงบประมาณ พ.ศ.</label>
            <input id="as-yr" value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)} className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-center text-sm font-bold" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="rounded-full bg-blue-100 px-3 py-1 text-blue-900">คะแนนรวม: {formatScore(calc.weightedTotal)} / 100</span>
            <span className={`rounded-full px-3 py-1 ${calc.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
              {calc.gradeTier} ({calc.passed ? 'ผ่านเกณฑ์ > 50%' : 'ไม่ผ่านเกณฑ์'})
            </span>
          </div>
        </div>

        <div className="max-h-[48dvh] space-y-4 overflow-y-auto pr-1">
          {domains.map((dom, dIdx) => {
            const dRes = calc.domainResults[dIdx];
            return (
              <div key={dom.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-800 px-4 py-2.5 text-white">
                  <h3 className="text-sm font-bold">{dom.title}</h3>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-bold">
                    ได้ {dRes.rawSum}/{dRes.maxSum} → ถ่วงน้ำหนัก {formatScore(dRes.weighted)}/{dom.weight}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 p-3">
                  {dom.indicators.map((ind) => {
                    const selected = scores[ind.code] ?? 0;
                    return (
                      <div key={ind.code} className="space-y-2 py-3 first:pt-1 last:pb-1">
                        <p className="text-sm font-bold text-slate-900">
                          <span className="mr-1.5 inline-block rounded bg-blue-50 px-1.5 py-0.5 text-xs text-blue-800">{ind.code}</span>
                          {ind.label}
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          {ind.options.map((opt) => {
                            const active = selected === opt.score;
                            return (
                              <button
                                key={opt.score}
                                type="button"
                                onClick={() => setScores((p) => ({ ...p, [ind.code]: opt.score }))}
                                className={`flex items-start gap-2 rounded-xl border p-2.5 text-left text-xs transition ${
                                  active
                                    ? 'border-blue-600 bg-blue-50 text-blue-950 ring-1 ring-blue-600'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                                  {opt.score}
                                </span>
                                <span className="leading-snug">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${calc.passed ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
          <div className="flex items-center gap-2 font-bold">
            {calc.passed ? <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" /> : <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />}
            <span>ผลการประเมิน: {calc.gradeTier} ({formatScore(calc.weightedTotal)} คะแนน)</span>
          </div>
          <span className="text-xs font-semibold">สูตร: (คะแนนที่ได้ × น้ำหนักด้าน) ÷ คะแนนเต็มด้าน</span>
        </div>

        <div className="space-y-1">
          <label htmlFor="as-res" className="block text-sm font-semibold text-slate-800">หมายเหตุเพิ่มเติมของคณะผู้ตรวจประเมิน</label>
          <textarea id="as-res" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ระบุข้อสังเกตหรือคำแนะนำเพิ่มเติม (ถ้ามี)..." className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base" />
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            <span>บันทึกผลประเมิน</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
