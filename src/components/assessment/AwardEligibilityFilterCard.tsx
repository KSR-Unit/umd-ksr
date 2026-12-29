'use client';

import React from 'react';
import { AlertTriangle, Calendar, Loader2, RotateCcw, Save, SlidersHorizontal } from 'lucide-react';
import {
  DEFAULT_AWARD_ELIGIBILITY_2570,
  getGradeTierMinScore,
  inferCompatibleMinGrade,
  type AwardEligibilityConfig,
} from '@/config/awardCriteria';
import { resolveRegisteredCutoffDate } from '@/lib/centerEligibility';
import { formatThaiDate } from '@/utils/formatters';
import type { GradeTierRule } from '@/types/staffCenters';

export interface AnnualYearOption {
  year: string;
  count: number;
}

export function AwardEligibilityFilterCard({
  targetYear,
  endDate,
  draft,
  savedConfig,
  yearOptions,
  gradeTiers,
  readOnly,
  saving,
  onChange,
  onSave,
  onRevert,
}: {
  targetYear: string;
  endDate: string;
  draft: AwardEligibilityConfig;
  savedConfig: AwardEligibilityConfig;
  yearOptions: AnnualYearOption[];
  gradeTiers: GradeTierRule[];
  readOnly: boolean;
  saving: boolean;
  onChange: (next: AwardEligibilityConfig) => void;
  onSave: () => Promise<void>;
  onRevert: () => void;
}) {
  const minA = getGradeTierMinScore('A', gradeTiers);
  const minB = getGradeTierMinScore('B', gradeTiers);
  const minC = getGradeTierMinScore('C', gradeTiers);
  const minD = getGradeTierMinScore('D', gradeTiers);
  const minE = getGradeTierMinScore('E', gradeTiers);

  const isDirectDate = Boolean(draft.registered_before_date);
  const autoCutoff = resolveRegisteredCutoffDate(endDate, draft.min_registered_years, null);
  const effectiveCutoff = resolveRegisteredCutoffDate(endDate, draft.min_registered_years, draft.registered_before_date);

  const hasCurrentYearInDb = yearOptions.some((o) => o.year === draft.required_eval_year);
  const isDirty =
    draft.required_eval_year !== savedConfig.required_eval_year ||
    draft.min_grade !== savedConfig.min_grade ||
    draft.min_score !== savedConfig.min_score ||
    draft.min_registered_years !== savedConfig.min_registered_years ||
    (draft.registered_before_date || null) !== (savedConfig.registered_before_date || null) ||
    draft.require_active_center !== savedConfig.require_active_center;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-blue-600" />
          <h3 className="text-sm font-extrabold text-slate-900">คุณสมบัติผู้มีสิทธิ์สมัครประกวดปี {targetYear} (ปรับแล้วเห็นรายชื่อศูนย์ทันที)</h3>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...DEFAULT_AWARD_ELIGIBILITY_2570,
                  required_eval_year: String((parseInt(targetYear, 10) || 2570) - 1),
                  stage1_pass_score: draft.stage1_pass_score,
                  drive_folder_url: draft.drive_folder_url || null,
                })
              }
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" /><span>ค่ามาตรฐานปี 2570</span>
            </button>
            <button
              type="button"
              disabled={saving || !isDirty}
              onClick={onSave}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>บันทึกคุณสมบัติปี {targetYear}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="space-y-1 text-xs font-bold text-slate-700">
          <span>1. ปีผลประเมินมาตรฐานที่ใช้อ้างอิง (จากฐานข้อมูลจริง)</span>
          <select
            disabled={readOnly}
            value={draft.required_eval_year}
            onChange={(e) => onChange({ ...draft, required_eval_year: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base disabled:bg-slate-100"
          >
            {!hasCurrentYearInDb && draft.required_eval_year && (
              <option value={draft.required_eval_year}>
                ปี {draft.required_eval_year} — ยังไม่มีผลประเมินประจำปีในระบบ
              </option>
            )}
            {yearOptions.map((opt) => (
              <option key={opt.year} value={opt.year}>
                ปี {opt.year} (มีผลประเมิน {opt.count.toLocaleString('th-TH')} ศูนย์)
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-bold text-slate-700">
          <span>2. ระดับเกรดขั้นต่ำ (ครบ 5 ระดับ A–E)</span>
          <select
            disabled={readOnly}
            value={draft.min_grade}
            onChange={(e) => {
              const g = e.target.value as AwardEligibilityConfig['min_grade'];
              onChange({ ...draft, min_grade: g, min_score: getGradeTierMinScore(g, gradeTiers) });
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base disabled:bg-slate-100"
          >
            <option value="A">ระดับดีเด่น A ({minA}+ คะแนน)</option>
            <option value="B">ระดับดีมาก B ขึ้นไป ({minB}+ คะแนน)</option>
            <option value="C">ระดับดี C ขึ้นไป ({minC}+ คะแนน)</option>
            <option value="D">ระดับพอใช้ D ขึ้นไป ({minD}+ คะแนน)</option>
            <option value="E">ระดับต้องพัฒนา E ขึ้นไป ({minE}+ คะแนน)</option>
            <option value="all">ทุกระดับเกรด (คัดตามคะแนนขั้นต่ำ)</option>
          </select>
        </label>

        <label className="space-y-1 text-xs font-bold text-slate-700">
          <span>คะแนนประเมินมาตรฐานขั้นต่ำ</span>
          <input
            type="number"
            min={0}
            max={100}
            step="0.01"
            disabled={readOnly}
            value={draft.min_score}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const sc = Math.max(0, Math.min(100, Number(e.target.value) || 0));
              onChange({ ...draft, min_score: sc, min_grade: inferCompatibleMinGrade(draft.min_grade, sc, gradeTiers) });
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold disabled:bg-slate-100"
          />
        </label>
      </div>

      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <Calendar className="h-3.5 w-3.5 text-blue-600" />
            <span>3. เกณฑ์ระยะเวลาขึ้นทะเบียนจัดตั้งศูนย์</span>
          </span>
          <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
            วันตัดรอบที่ใช้จริง: {effectiveCutoff ? `ขึ้นทะเบียนไม่เกิน ${formatThaiDate(effectiveCutoff, true)}` : 'ไม่จำกัดวันที่'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition ${!isDirectDate ? 'border-blue-500 bg-white shadow-xs' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
            <input
              type="radio"
              name="cutoff-mode"
              disabled={readOnly}
              checked={!isDirectDate}
              onChange={() => onChange({ ...draft, registered_before_date: null, min_registered_years: Math.max(0, draft.min_registered_years || 1) })}
              className="mt-1 h-4 w-4"
            />
            <div className="flex-1 space-y-1.5">
              <span className="block font-bold text-slate-900">คำนวณอัตโนมัติย้อนหลังจากวันปิดรับสมัคร</span>
              <div className="flex items-center gap-2">
                <span>ขึ้นทะเบียนมาแล้วไม่น้อยกว่า</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  disabled={readOnly || isDirectDate}
                  value={draft.min_registered_years}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => onChange({ ...draft, registered_before_date: null, min_registered_years: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-base font-bold disabled:bg-slate-100"
                />
                <span>ปีปฏิทิน</span>
              </div>
              <p className="text-[11px] text-slate-500">
                {endDate ? `วันปิดรับสมัคร ${formatThaiDate(endDate, true)} → ตัดรอบ ${autoCutoff ? formatThaiDate(autoCutoff, true) : 'ไม่จำกัด'}` : 'อ้างอิงจากวันปิดรับสมัครในแท็บ 1'}
              </p>
            </div>
          </label>

          <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition ${isDirectDate ? 'border-blue-500 bg-white shadow-xs' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
            <input
              type="radio"
              name="cutoff-mode"
              disabled={readOnly}
              checked={isDirectDate}
              onChange={() => onChange({ ...draft, registered_before_date: autoCutoff || new Date().toISOString().slice(0, 10) })}
              className="mt-1 h-4 w-4"
            />
            <div className="flex-1 space-y-1.5">
              <span className="block font-bold text-slate-900">กำหนดวันตัดรอบขึ้นทะเบียนเองโดยตรง</span>
              <input
                type="date"
                disabled={readOnly || !isDirectDate}
                value={draft.registered_before_date || ''}
                onChange={(e) => onChange({ ...draft, registered_before_date: e.target.value || null })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base disabled:bg-slate-100"
              />
              <p className="text-[11px] text-slate-500">ใช้เมื่อต้องการระบุวันตัดรอบเองแทนการนับย้อนหลังจากวันปิดรับสมัคร</p>
            </div>
          </label>
        </div>

        <label className="flex items-center gap-2 pt-1 text-xs font-bold text-slate-800">
          <input type="checkbox" disabled={readOnly} checked={draft.require_active_center} onChange={(e) => onChange({ ...draft, require_active_center: e.target.checked })} className="h-5 w-5 rounded" />
          <span>ต้องเป็นศูนย์ที่เปิดดำเนินการอยู่ในปัจจุบัน (ตัดศูนย์ที่มีคำสั่งยุติออก)</span>
        </label>
      </div>

      {isDirty && !readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>มีการปรับคุณสมบัติที่ยังไม่บันทึก กรุณากด “บันทึกคุณสมบัติปี {targetYear}” เพื่อให้หน้าศูนย์และสิทธิ์การสมัครตรงกัน</span>
          </div>
          <button type="button" onClick={onRevert} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-1 font-bold text-amber-900 hover:bg-amber-100">
            <RotateCcw className="h-3.5 w-3.5" /><span>คืนค่าเดิม</span>
          </button>
        </div>
      )}
    </div>
  );
}
