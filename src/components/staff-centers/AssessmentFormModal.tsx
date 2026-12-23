'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Save, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { ANNUAL_DOMAINS, ESTABLISHMENT_DOMAINS, computeGradeTier } from '@/config/centerStandards';
import { fetchRegistrySettings, getDefaultRegistrySettings } from '@/services/registrySettingsService';
import type { CenterAssessment, MasterCenter, RegistrySettings } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';

interface AssessmentFormModalProps {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  defaultType: 'establishment' | 'annual';
  editing?: CenterAssessment | null;
  existingAssessments?: CenterAssessment[];
  onSave: (payload: Partial<CenterAssessment>, id?: string) => Promise<void>;
}

function formatScore(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
}

export function AssessmentFormModal({
  open,
  onClose,
  center,
  defaultType,
  editing = null,
  existingAssessments = [],
  onSave,
}: AssessmentFormModalProps) {
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear() + 543));
  const [note, setNote] = useState('');
  const [scores, setScores] = useState<Record<string, number>>({});
  const [settings, setSettings] = useState<RegistrySettings>(getDefaultRegistrySettings);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const activeType: 'establishment' | 'annual' = editing?.assessment_type ?? defaultType;

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (editing) {
      const raw = (editing.raw_data || {}) as Record<string, any>;
      setScores((raw.scores && typeof raw.scores === 'object' ? { ...raw.scores } : {}) as Record<string, number>);
      setNote(typeof raw.notes === 'string' ? raw.notes : '');
      setFiscalYear(editing.fiscal_year || String(new Date().getFullYear() + 543));
    } else {
      setScores({});
      setNote('');
      setFiscalYear(String(new Date().getFullYear() + 543));
    }
    fetchRegistrySettings().then(setSettings).catch(() => {});
  }, [open, defaultType, editing]);

  const domains = useMemo(() => {
    if (activeType === 'establishment') {
      return settings.establishment_domains.length > 0 ? settings.establishment_domains : ESTABLISHMENT_DOMAINS;
    }
    return settings.annual_domains.length > 0 ? settings.annual_domains : ANNUAL_DOMAINS;
  }, [activeType, settings]);

  const indicatorCount = useMemo(
    () => domains.reduce((acc, d) => acc + d.indicators.length, 0),
    [domains]
  );

  const calc = useMemo(() => {
    const domainResults = domains.map((d) => {
      const rawSum = d.indicators.reduce((acc, ind) => acc + (scores[ind.code] ?? 0), 0);
      const maxSum = d.indicators.reduce((acc, ind) => acc + ind.maxScore, 0) || 1;
      const weighted = (rawSum * d.weight) / maxSum;
      return { id: d.id, title: d.title, weight: d.weight, rawSum, maxSum, weighted };
    });
    const weightedTotal = domainResults.reduce((acc, r) => acc + r.weighted, 0);
    const threshold = settings.pass_threshold ?? 50;
    const passed = weightedTotal > threshold;
    const gradeTier = computeGradeTier(weightedTotal, settings.grade_tiers);
    return { domainResults, weightedTotal, passed, gradeTier, threshold };
  }, [domains, scores, settings]);

  const duplicateConflict = useMemo(() => {
    const cleanYear = fiscalYear.trim();
    if (activeType === 'annual' && /^\d{4}$/.test(cleanYear)) {
      return existingAssessments.find(
        (a) =>
          a.assessment_type === 'annual' &&
          a.id !== editing?.id &&
          String(a.fiscal_year || '').trim() === cleanYear
      );
    }
    if (activeType === 'establishment' && !editing) {
      return existingAssessments.find((a) => a.assessment_type === 'establishment');
    }
    return undefined;
  }, [activeType, fiscalYear, existingAssessments, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanYear = fiscalYear.trim();
    if (!/^\d{4}$/.test(cleanYear)) {
      setErrorMsg('กรุณาระบุปีงบประมาณ พ.ศ. 4 หลัก (เช่น 2569)');
      return;
    }
    if (duplicateConflict) {
      setErrorMsg(
        activeType === 'annual'
          ? `ศูนย์นี้มีผลประเมินประจำปีงบประมาณ พ.ศ. ${cleanYear} อยู่แล้ว กรุณากด "แก้ไข" ที่รายการเดิมแทนการเพิ่มซ้ำ`
          : 'ศูนย์นี้มีผลประเมินตรวจตั้งครั้งแรกอยู่แล้ว กรุณากด "แก้ไข" ที่รายการเดิมแทนการเพิ่มซ้ำ'
      );
      return;
    }
    setSaving(true);
    try {
      const summary = `คะแนนถ่วงน้ำหนักรวม ${formatScore(calc.weightedTotal)} คะแนน (${calc.passed ? `ผ่านเกณฑ์ > ${formatScore(calc.threshold)}%` : 'ไม่ผ่านเกณฑ์'})`;
      await onSave(
        {
          center_id: center.id,
          legacy_center_key: center.legacy_rowkey,
          center_code: center.center_code,
          center_name: center.name,
          province: center.province,
          district: center.district,
          subdistrict: center.subdistrict,
          assessment_type: activeType,
          fiscal_year: cleanYear,
          grade_tier: calc.gradeTier,
          assessment_result: note.trim() ? `${summary} — ${note.trim()}` : summary,
          raw_data: {
            ...(editing?.raw_data || {}),
            weighted_total: Number(calc.weightedTotal.toFixed(2)),
            total_score: Number(calc.weightedTotal.toFixed(2)),
            passed: calc.passed,
            grade_tier: calc.gradeTier,
            domain_results: calc.domainResults,
            scores,
            notes: note.trim(),
          },
        },
        editing?.id
      );
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกผลประเมินไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={
        editing
          ? (activeType === 'establishment' ? 'แก้ไขผลตรวจมาตรฐานก่อนขึ้นทะเบียนศูนย์ฯ' : 'แก้ไขผลประเมินมาตรฐานศูนย์ฯ ประจำปี')
          : (activeType === 'establishment' ? 'แบบตรวจมาตรฐานก่อนขึ้นทะเบียนศูนย์ฯ' : 'แบบประเมินมาตรฐานศูนย์ฯ ประจำปี')
      }
      subtitle={`${center.name} • ${domains.length} ด้าน ${indicatorCount} ตัวชี้วัด`}
      maxWidthClass="max-w-4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {(errorMsg || duplicateConflict) && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>
              {errorMsg ||
                (activeType === 'annual'
                  ? `ศูนย์นี้มีผลประเมินประจำปีงบประมาณ พ.ศ. ${fiscalYear} อยู่แล้ว กรุณาเปลี่ยนปีงบประมาณ หรือกลับไปกด "แก้ไข" ในรายการเดิม`
                  : 'ศูนย์นี้มีผลประเมินตรวจตั้งอยู่แล้ว กรุณากลับไปกด "แก้ไข" ในรายการเดิม')}
            </span>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="as-yr" className="text-sm font-semibold text-slate-800">ปีงบประมาณ พ.ศ.</label>
            <input
              id="as-yr"
              inputMode="numeric"
              maxLength={4}
              disabled={Boolean(editing)}
              value={fiscalYear}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setFiscalYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-center text-base font-bold disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
            />
            {editing && <span className="text-xs font-medium text-slate-500">(ล็อกปีงบประมาณเดิม)</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="rounded-full bg-blue-100 px-3 py-1 text-blue-900">คะแนนรวม: {formatScore(calc.weightedTotal)} / 100</span>
            <span className={`rounded-full px-3 py-1 ${calc.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
              {calc.gradeTier} ({calc.passed ? `ผ่านเกณฑ์ > ${formatScore(calc.threshold)}%` : 'ไม่ผ่านเกณฑ์'})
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
                                  active ? 'border-blue-600 bg-blue-50 text-blue-950 ring-1 ring-blue-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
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
            {calc.passed ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <AlertTriangle className="h-5 w-5 text-amber-600" />}
            <span>ผลการประเมิน: {calc.gradeTier} ({formatScore(calc.weightedTotal)} คะแนน)</span>
          </div>
          <span className="text-xs font-semibold">สูตร: (คะแนนที่ได้ × น้ำหนักด้าน) ÷ คะแนนเต็มด้าน</span>
        </div>

        <div className="space-y-1">
          <label htmlFor="as-res" className="block text-sm font-semibold text-slate-800">หมายเหตุเพิ่มเติมของคณะผู้ตรวจประเมิน</label>
          <textarea id="as-res" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ระบุข้อสังเกตหรือคำแนะนำเพิ่มเติม (ถ้ามี)..." className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base" />
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving || Boolean(duplicateConflict)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>{editing ? 'บันทึกการแก้ไขผลประเมิน' : 'บันทึกผลประเมิน'}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
