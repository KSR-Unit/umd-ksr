'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Save, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ANNUAL_DOMAINS, ESTABLISHMENT_DOMAINS } from '@/config/centerStandards';
import type { CenterAssessment, MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';

interface AssessmentFormModalProps {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  defaultType: 'establishment' | 'annual';
  onSave: (payload: Partial<CenterAssessment>) => Promise<void>;
}

const GRADES = [
  'ระดับดีเด่น A',
  'ระดับดีมาก B',
  'ระดับดี C',
  'ระดับพอใช้ D',
  'ระดับต้องพัฒนา E',
  'ผ่านเกณฑ์ตรวจตั้ง',
  'ไม่ผ่านเกณฑ์',
  'ไม่พร้อมรับการประเมิน',
  'ยุติ',
];

function formatPercent(val: number): string {
  return Number.isInteger(val) ? `${val}%` : `${val.toFixed(2)}%`;
}

export function AssessmentFormModal({ open, onClose, center, defaultType, onSave }: AssessmentFormModalProps) {
  const [form, setForm] = useState<Partial<CenterAssessment>>({});
  const [scores, setScores] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const assessmentType = (form.assessment_type || defaultType) as 'establishment' | 'annual';
  const domains = assessmentType === 'establishment' ? ESTABLISHMENT_DOMAINS : ANNUAL_DOMAINS;

  useEffect(() => {
    if (!open) return;
    setScores({});
    setForm({
      center_id: center.id,
      legacy_center_key: center.legacy_rowkey,
      center_code: center.center_code,
      center_name: center.name,
      province: center.province,
      district: center.district,
      subdistrict: center.subdistrict,
      assessment_type: defaultType,
      fiscal_year: String(new Date().getFullYear() + 543),
      assessment_result: '',
      grade_tier: defaultType === 'establishment' ? 'ผ่านเกณฑ์ตรวจตั้ง' : 'ระดับดี C',
    });
  }, [open, center, defaultType]);

  const stats = useMemo(() => {
    const allIndicators = domains.flatMap((d) => d.indicators);
    const totalCount = allIndicators.length || 1;
    const sum = allIndicators.reduce((acc, ind) => acc + (Number(scores[ind.code]) || 0), 0);
    const avg = sum / totalCount;
    const passed = avg > 50;
    const domainAverages = domains.map((d) => {
      const dSum = d.indicators.reduce((acc, ind) => acc + (Number(scores[ind.code]) || 0), 0);
      return { id: d.id, title: d.title, avg: d.indicators.length ? dSum / d.indicators.length : 0 };
    });
    return { avg, passed, totalCount, domainAverages };
  }, [domains, scores]);

  const handleScoreChange = (code: string, raw: string) => {
    const num = Math.max(0, Math.min(100, Number(raw) || 0));
    setScores((prev) => ({ ...prev, [code]: num }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const autoSummary = `คะแนนถ่วงน้ำหนักรวม ${formatPercent(stats.avg)} (${stats.passed ? 'ผ่านเกณฑ์ > 50%' : 'ไม่ผ่านเกณฑ์'})`;
      const finalResult = form.assessment_result?.trim()
        ? `${autoSummary} — ${form.assessment_result.trim()}`
        : autoSummary;

      await onSave({
        ...form,
        assessment_result: finalResult,
        raw_data: {
          standard_notice: 'ประกาศนายทะเบียน 1 เมษายน 2567',
          indicator_count: stats.totalCount,
          weighted_total_percent: Number(stats.avg.toFixed(2)),
          passed: stats.passed,
          domain_averages: stats.domainAverages,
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
      title="บันทึกผลการตรวจประเมินมาตรฐานศูนย์ฯ"
      subtitle={`${center.name} • ${assessmentType === 'establishment' ? 'ตรวจก่อนขึ้นทะเบียน (3 ด้าน 8 ตัวชี้วัด)' : 'ประเมินประจำปี (4 ด้าน 28 ตัวชี้วัด)'}`}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="as-type" className="block text-sm font-semibold text-slate-800">ประเภทการประเมิน</label>
            <select
              id="as-type"
              value={assessmentType}
              onChange={(e) => {
                const nextType = e.target.value as 'establishment' | 'annual';
                setScores({});
                setForm((p) => ({
                  ...p,
                  assessment_type: nextType,
                  grade_tier: nextType === 'establishment' ? 'ผ่านเกณฑ์ตรวจตั้ง' : 'ระดับดี C',
                }));
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
            >
              <option value="establishment">ประเมินตรวจตั้งครั้งแรก (8 ตัวชี้วัด)</option>
              <option value="annual">ประเมินมาตรฐานประจำปี (28 ตัวชี้วัด)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="as-yr" className="block text-sm font-semibold text-slate-800">ปีงบประมาณ พ.ศ.</label>
            <input id="as-yr" value={form.fiscal_year || ''} onChange={(e) => setForm((p) => ({ ...p, fiscal_year: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="as-grade" className="block text-sm font-semibold text-slate-800">ระดับผลการประเมิน</label>
            <select id="as-grade" value={form.grade_tier || ''} onChange={(e) => setForm((p) => ({ ...p, grade_tier: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
              {GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
        </div>

        <div className="max-h-[44dvh] space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
          {domains.map((dom) => (
            <div key={dom.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
              <h3 className="text-sm font-bold text-blue-900">{dom.title}</h3>
              <div className="divide-y divide-slate-100">
                {dom.indicators.map((ind) => (
                  <div key={ind.code} className="flex flex-col justify-between gap-2 py-2 sm:flex-row sm:items-center">
                    <label htmlFor={`ind-${ind.code}`} className="text-xs leading-relaxed text-slate-800 sm:text-sm">
                      <span className="font-bold text-slate-900">{ind.code}</span> {ind.label}
                    </label>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <input
                        id={`ind-${ind.code}`}
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={scores[ind.code] ?? 0}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => handleScoreChange(ind.code, e.target.value)}
                        className="min-h-[40px] w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-right text-base font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      <span className="text-xs text-slate-500">%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${stats.passed ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
          <div className="flex items-center gap-2 font-bold">
            {stats.passed ? <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" /> : <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />}
            <span>คะแนนรวมถ่วงน้ำหนัก: {formatPercent(stats.avg)}</span>
          </div>
          <span className="rounded-full bg-white px-3 py-0.5 text-xs font-bold">
            {stats.passed ? 'เกินร้อยละ 50 — ผ่านเกณฑ์' : 'ไม่เกินร้อยละ 50 — ไม่ผ่านเกณฑ์'}
          </span>
        </div>

        <div className="space-y-1">
          <label htmlFor="as-res" className="block text-sm font-semibold text-slate-800">หมายเหตุเพิ่มเติมของคณะผู้ตรวจประเมิน</label>
          <textarea id="as-res" rows={2} value={form.assessment_result || ''} onChange={(e) => setForm((p) => ({ ...p, assessment_result: e.target.value }))} placeholder="ระบุข้อสังเกตหรือคำแนะนำเพิ่มเติม (ถ้ามี)..." className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base" />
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
