'use client';

import React from 'react';
import { CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import type { AwardConsentItem, AwardDeclarationData } from '@/config/awardCriteria';

interface AwardConsentStepProps {
  totalScore: number;
  maxTotalScore: number;
  stage1PassScore: number;
  completedCount: number;
  totalItemsCount: number;
  consentItems: AwardConsentItem[];
  declaration: AwardDeclarationData;
  readOnly: boolean;
  onChange: (patch: Partial<AwardDeclarationData>) => void;
}

export function AwardConsentStep({
  totalScore,
  maxTotalScore,
  stage1PassScore,
  completedCount,
  totalItemsCount,
  consentItems,
  declaration,
  readOnly,
  onChange,
}: AwardConsentStepProps) {
  const passStage1 = totalScore >= stage1PassScore;
  const formattedScore = Number.isInteger(totalScore) ? String(totalScore) : totalScore.toFixed(2);
  const checkedConsentCount = consentItems.filter((c) => Boolean(declaration.consents[c.id])).length;
  const allConsentsChecked = consentItems.length > 0 && checkedConsentCount === consentItems.length;

  const toggleConsent = (id: string) => {
    if (readOnly) return;
    onChange({
      consents: {
        ...declaration.consents,
        [id]: !declaration.consents[id],
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className={`flex items-start gap-3 rounded-2xl border p-4 ${passStage1 ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950' : 'border-amber-200 bg-amber-50/70 text-amber-950'}`}>
        {passStage1 ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
        ) : (
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
        )}
        <div className="space-y-0.5 text-xs leading-relaxed">
          <p className="text-sm font-bold">
            คะแนนประเมินตนเองขั้นที่ 1: {formattedScore} / {maxTotalScore} คะแนน (กรอกแล้ว {completedCount} / {totalItemsCount} ข้อ)
          </p>
          <p>
            {completedCount < totalItemsCount
              ? `ยังเลือกคะแนนประเมินตนเองไม่ครบทุกข้อ (ขาดอีก ${totalItemsCount - completedCount} ข้อ) — กรุณากลับไปเลือกคะแนนให้ครบทั้ง ${totalItemsCount} ข้อก่อนจึงจะสามารถกดส่งแบบประเมินได้`
              : passStage1
                ? `ผ่านเกณฑ์ขั้นต่ำขั้นที่ 1 (${stage1PassScore} คะแนนขึ้นไป) สำหรับเข้าสู่การตรวจผลงานเชิงประจักษ์ขั้นที่ 2 (Site Visit Review 100 คะแนน: 65–74 ชมเชย / 75–84 ดี / 85 ขึ้นไป ดีเด่น)`
                : `ยังไม่ถึงเกณฑ์ผ่านขั้นที่ 1 (${stage1PassScore} คะแนนขึ้นไป) ท่านยังสามารถบันทึกฉบับร่างหรือยื่นสมัครได้ตามหลักเกณฑ์`}
          </p>
        </div>
      </div>

      {/* ข้อ 2.5 ประวัติการเคยได้รับรางวัล */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <p className="text-sm font-bold text-slate-900">ประวัติการเคยได้รับรางวัลองค์กรต้นแบบด้านสิทธิมนุษยชน (ข้อ 2.5)</p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={readOnly}
            onClick={() => onChange({ previously_awarded: false, previous_award_year: '', continuation_note: '' })}
            className={`min-h-11 rounded-xl border px-4 py-2.5 text-left text-xs font-bold transition ${
              !declaration.previously_awarded
                ? 'border-blue-600 bg-blue-50 text-blue-900'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            ยังไม่เคยได้รับรางวัลองค์กรต้นแบบฯ มาก่อน
          </button>
          <button
            type="button"
            disabled={readOnly}
            onClick={() => onChange({ previously_awarded: true })}
            className={`min-h-11 rounded-xl border px-4 py-2.5 text-left text-xs font-bold transition ${
              declaration.previously_awarded
                ? 'border-blue-600 bg-blue-50 text-blue-900'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            เคยได้รับรางวัลองค์กรต้นแบบฯ มาแล้ว
          </button>
        </div>

        {declaration.previously_awarded && (
          <div className="max-w-xs space-y-1 pt-1">
            <label htmlFor="prev-award-yr" className="block text-xs font-bold text-slate-700">
              ปี พ.ศ. ที่เคยได้รับรางวัล <span className="text-red-600">*</span>
            </label>
            <input
              id="prev-award-yr"
              type="text"
              maxLength={20}
              disabled={readOnly}
              placeholder="เช่น 2568"
              value={declaration.previous_award_year}
              onChange={(e) => onChange({ previous_award_year: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base disabled:bg-slate-100"
            />
          </div>
        )}
      </div>

      {/* ข้อ 2.1, 2.2, 2.4, 2.6 คำรับรองและการให้ความยินยอม */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <span>คำรับรองและการให้ความยินยอมตามหลักเกณฑ์</span>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
              allConsentsChecked
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            รับรองแล้ว {checkedConsentCount} / {consentItems.length} ข้อ (ต้องครบทุกข้อ)
          </span>
        </div>

        <div className="space-y-1">
          <label htmlFor="cert-pres-name" className="block text-xs font-bold text-slate-700">
            ชื่อ-สกุล ประธานคณะทำงานบริหารประจำศูนย์ฯ ผู้ลงนามรับรอง (ข้อ 2.1) <span className="text-red-600">*</span>
          </label>
          <input
            id="cert-pres-name"
            type="text"
            disabled={readOnly}
            placeholder="ระบุคำนำหน้า ชื่อ และนามสกุล ประธานคณะทำงาน"
            value={declaration.certified_by_name}
            onChange={(e) => onChange({ certified_by_name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base disabled:bg-slate-100"
          />
        </div>

        <div className="space-y-2 pt-1">
          {consentItems.map((item) => {
            const checked = Boolean(declaration.consents[item.id]);
            return (
              <label
                key={item.id}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs leading-relaxed transition ${
                  checked ? 'border-emerald-300 bg-emerald-50/50 text-slate-900' : 'border-slate-200 bg-slate-50/50 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={checked}
                  onChange={() => toggleConsent(item.id)}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-blue-600"
                />
                <span>
                  <strong className="text-blue-800">[ข้อ {item.clause}]</strong> {item.label}
                  <span className="ml-1 text-red-600">*</span>
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
