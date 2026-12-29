'use client';

import React, { useState } from 'react';
import { Plus, Trash2, Save, RotateCcw, Loader2 } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import {
  AWARD_CRITERIA_SECTIONS,
  DEFAULT_AWARD_ELIGIBILITY_2570,
  getGradeTierMinScore,
  inferCompatibleMinGrade,
  type AwardCriteriaSection,
  type AwardEligibilityConfig,
} from '@/config/awardCriteria';
import { DEFAULT_GRADE_TIERS } from '@/config/centerStandards';
import type { GradeTierRule } from '@/types/staffCenters';
import { fetchRegistrySettings } from '@/services/registrySettingsService';

interface AwardConfigEditorModalProps {
  open: boolean;
  onClose: () => void;
  targetYear: string;
  initialEligibility: AwardEligibilityConfig;
  initialCriteria: AwardCriteriaSection[];
  onSave: (eligibility: AwardEligibilityConfig, criteria: AwardCriteriaSection[]) => Promise<void>;
}

export function AwardConfigEditorModal({
  open,
  onClose,
  targetYear,
  initialEligibility,
  initialCriteria,
  onSave,
}: AwardConfigEditorModalProps) {
  const [elig, setElig] = useState<AwardEligibilityConfig>(initialEligibility);
  const [sections, setSections] = useState<AwardCriteriaSection[]>(initialCriteria);
  const [gradeTiers, setGradeTiers] = useState<GradeTierRule[]>(DEFAULT_GRADE_TIERS);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (open) {
      setElig(initialEligibility);
      setSections(JSON.parse(JSON.stringify(initialCriteria)));
      fetchRegistrySettings()
        .then((s) => { if (s.grade_tiers.length > 0) setGradeTiers(s.grade_tiers); })
        .catch(() => {});
    }
  }, [open, initialEligibility, initialCriteria]);

  const minA = getGradeTierMinScore('A', gradeTiers);
  const minB = getGradeTierMinScore('B', gradeTiers);
  const minC = getGradeTierMinScore('C', gradeTiers);

  const totalMaxScore = sections.reduce(
    (sum, s) => sum + s.items.reduce((acc, it) => acc + (Number(it.maxScore) || 0), 0),
    0
  );

  const updateItem = (sIdx: number, iIdx: number, patch: Partial<AwardCriteriaSection['items'][number]>) => {
    setSections((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        const nextItems = sec.items.map((it, ii) => (ii === iIdx ? { ...it, ...patch } : it));
        return { ...sec, maxPoints: nextItems.reduce((a, b) => a + (Number(b.maxScore) || 0), 0), items: nextItems };
      })
    );
  };

  const addItem = (sIdx: number) => {
    setSections((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        const nextNo = sec.items.length + 1;
        const newId = `${sec.step}_${nextNo}_${Date.now().toString().slice(-3)}`;
        const nextItems = [...sec.items, { id: newId, title: 'ระบุชื่อตัวชี้วัดย่อยใหม่', maxScore: 5, scoreStep: 1, rubric: [] }];
        return { ...sec, maxPoints: nextItems.reduce((a, b) => a + (Number(b.maxScore) || 0), 0), items: nextItems };
      })
    );
  };

  const removeItem = (sIdx: number, iIdx: number) => {
    setSections((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        const nextItems = sec.items.filter((_, ii) => ii !== iIdx);
        return { ...sec, maxPoints: nextItems.reduce((a, b) => a + (Number(b.maxScore) || 0), 0), items: nextItems };
      })
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(elig, sections);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`ตั้งค่าคุณสมบัติและเกณฑ์ตัวชี้วัดองค์กรต้นแบบ ประจำปี ${targetYear}`}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-5">
        <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
          <h3 className="text-sm font-bold text-blue-950">1. คุณสมบัติผู้มีสิทธิ์สมัครและเกณฑ์ผ่านขั้นที่ 1</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs font-bold text-slate-700">
              <span>ปีผลประเมินมาตรฐานที่ใช้อ้างอิง (พ.ศ.)</span>
              <input type="text" maxLength={4} value={elig.required_eval_year} onChange={(e) => setElig((p) => ({ ...p, required_eval_year: e.target.value.replace(/\D/g, '') }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
            </label>
            <label className="space-y-1 text-xs font-bold text-slate-700">
              <span>ระดับเกรดขั้นต่ำ</span>
              <select
                value={elig.min_grade}
                onChange={(e) => {
                  const nextGrade = e.target.value as AwardEligibilityConfig['min_grade'];
                  setElig((p) => ({
                    ...p,
                    min_grade: nextGrade,
                    min_score: getGradeTierMinScore(nextGrade, gradeTiers),
                  }));
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
              >
                <option value="A">ระดับดีเด่น A ({minA}+ คะแนน)</option>
                <option value="B">ระดับดีมาก B ขึ้นไป ({minB}+ คะแนน)</option>
                <option value="C">ระดับดี C ขึ้นไป ({minC}+ คะแนน)</option>
                <option value="all">ไม่จำกัดเกรด (คัดตามคะแนนขั้นต่ำ)</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-bold text-slate-700">
              <span>คะแนนประเมินมาตรฐานขั้นต่ำ</span>
              <input
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={elig.min_score}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const sc = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setElig((p) => ({
                    ...p,
                    min_score: sc,
                    min_grade: inferCompatibleMinGrade(p.min_grade, sc, gradeTiers),
                  }));
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
              />
            </label>
            <label className="space-y-1 text-xs font-bold text-slate-700">
              <span>ขึ้นทะเบียนไม่เกินวันที่ (กำหนดวันตัดรอบตรง)</span>
              <input
                type="date"
                value={elig.registered_before_date || ''}
                onChange={(e) => setElig((p) => ({ ...p, registered_before_date: e.target.value || null }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
              />
              <span className="block text-[11px] font-normal text-slate-500">เว้นว่าง = คำนวณย้อนหลังจากวันปิดรับสมัครตามจำนวนปี</span>
            </label>
            <label className="space-y-1 text-xs font-bold text-slate-700">
              <span>อายุขึ้นทะเบียนขั้นต่ำ (ปี) กรณีไม่ระบุวันตรง</span>
              <input type="number" min={0} max={10} value={elig.min_registered_years} onFocus={(e) => e.target.select()} onChange={(e) => setElig((p) => ({ ...p, min_registered_years: Math.max(0, Number(e.target.value) || 0) }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
            </label>
            <label className="space-y-1 text-xs font-bold text-slate-700">
              <span>คะแนนผ่านขั้นที่ 1 เข้าสู่ Site Visit</span>
              <input type="number" min={0} max={100} value={elig.stage1_pass_score} onFocus={(e) => e.target.select()} onChange={(e) => setElig((p) => ({ ...p, stage1_pass_score: Number(e.target.value) || 65 }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
            </label>
            <label className="flex items-center gap-2 pt-2 text-xs font-bold text-slate-800 sm:col-span-3">
              <input type="checkbox" checked={elig.require_active_center} onChange={(e) => setElig((p) => ({ ...p, require_active_center: e.target.checked }))} className="h-5 w-5 rounded" />
              <span>ต้องเป็นศูนย์ที่เปิดดำเนินการ (ไม่ยุติ)</span>
            </label>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              2. ตัวชี้วัดเกณฑ์เอกสารขั้นที่ 1 (รวมคะแนนเต็มปัจจุบัน:{' '}
              <span className={totalMaxScore === 100 ? 'text-emerald-700' : 'text-amber-700'}>{totalMaxScore} / 100 คะแนน</span>)
            </h3>
            <button
              type="button"
              onClick={() => {
                setElig({ ...DEFAULT_AWARD_ELIGIBILITY_2570, required_eval_year: String((parseInt(targetYear, 10) || 2570) - 1) });
                setSections(JSON.parse(JSON.stringify(AWARD_CRITERIA_SECTIONS)));
              }}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /><span>รีเซ็ตเป็นเกณฑ์มาตรฐานปี 2570</span>
            </button>
          </div>

          {sections.map((sec, sIdx) => (
            <div key={sec.step} className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <input
                  type="text"
                  value={sec.title}
                  onChange={(e) => setSections((prev) => prev.map((s, idx) => (idx === sIdx ? { ...s, title: e.target.value } : s)))}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold text-slate-900"
                />
                <button type="button" onClick={() => addItem(sIdx)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100">
                  <Plus className="h-3.5 w-3.5" /><span>เพิ่มข้อย่อย</span>
                </button>
              </div>
              {sec.items.map((item, iIdx) => (
                <div key={item.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input type="text" value={item.title} onChange={(e) => updateItem(sIdx, iIdx, { title: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold sm:col-span-7" />
                    <input type="number" min={1} max={100} value={item.maxScore} onFocus={(e) => e.target.select()} onChange={(e) => updateItem(sIdx, iIdx, { maxScore: Math.max(1, Number(e.target.value) || 1), allowedScores: undefined })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold sm:col-span-2" title="คะแนนเต็ม" />
                    <select value={String(item.scoreStep || 1)} onChange={(e) => updateItem(sIdx, iIdx, { scoreStep: Number(e.target.value), allowedScores: undefined })} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2">
                      <option value="1">ทีละ 1</option>
                      <option value="0.5">ทีละ 0.5</option>
                    </select>
                    <div className="flex justify-end sm:col-span-1">
                      <button type="button" onClick={() => removeItem(sIdx, iIdx)} title="ลบข้อย่อย" aria-label="ลบข้อย่อย" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="คำอธิบายเกณฑ์คะแนนย่อย (แยก 1 บรรทัดต่อ 1 ข้อ)"
                    value={(item.rubric || []).join('\n')}
                    onChange={(e) => updateItem(sIdx, iIdx, { rubric: e.target.value.split('\n').filter((l) => l.trim().length > 0) })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                  />
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-200 bg-white/95 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="button" disabled={saving} onClick={handleSave} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>บันทึกคุณสมบัติและตัวชี้วัด</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
