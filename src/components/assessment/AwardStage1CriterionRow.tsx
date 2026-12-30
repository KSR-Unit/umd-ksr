'use client';

import React from 'react';
import { AlertTriangle, Check, ExternalLink, Scale } from 'lucide-react';
import { getAllowedScoreOptions, type AwardCriterionItem } from '@/config/awardCriteria';
import type { StaffScreeningEntry, Stage1ResolutionEntry } from '@/types/awardStage1';

function fmtScore(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '-';
  const num = Number(n);
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export interface ItemAssessorFeedback {
  assessor_name: string;
  score: number | null;
  stance?: 'agree_staff' | 'disagree';
  comment?: string;
  status: string;
}

export function AwardStage1CriterionRow({
  item,
  centerAns,
  staffEntry,
  assessorFeedbacks,
  resolution,
  hideStaffScore,
  locked,
  onChange,
}: {
  item: AwardCriterionItem;
  centerAns: { score?: number | null; desc?: string; summary?: string; file_url?: string | null };
  staffEntry?: StaffScreeningEntry;
  assessorFeedbacks: ItemAssessorFeedback[];
  resolution: Stage1ResolutionEntry;
  hideStaffScore: boolean;
  locked: boolean;
  onChange: (patch: Partial<Stage1ResolutionEntry>) => void;
}) {
  const opts = getAllowedScoreOptions(item);
  const staffScore = staffEntry?.score ?? null;
  const centerText = centerAns?.desc || centerAns?.summary || '';

  const conflictFeedbacks = assessorFeedbacks.filter(
    (f) =>
      f.stance === 'disagree' ||
      (staffScore !== null && f.score !== null && Number(f.score) !== Number(staffScore))
  );
  const hasConflict = conflictFeedbacks.length > 0;
  const isCustomDecision = resolution.decision === 'adjusted' || resolution.decision === 'voted';

  return (
    <div
      className={`space-y-2.5 rounded-2xl border p-3.5 text-xs ${
        hasConflict ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
        <p className="font-bold leading-relaxed text-slate-900">{item.title}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          {hasConflict && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5" />เห็นต่าง {conflictFeedbacks.length} ท่าน
            </span>
          )}
          <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-bold text-slate-700">เต็ม {item.maxScore}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* ช่อง 1: ศูนย์ประเมินตนเอง */}
        <div className="space-y-1.5 rounded-xl border border-blue-100 bg-blue-50/40 p-2.5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-blue-900">1. ศูนย์ประเมินตนเอง: {fmtScore(centerAns?.score)}/{item.maxScore}</span>
            {centerAns?.file_url ? (
              <a href={centerAns.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-emerald-700 underline">
                <ExternalLink className="h-3.5 w-3.5" />หลักฐาน
              </a>
            ) : (
              <span className="text-[11px] text-rose-600">ไม่มีแนบ</span>
            )}
          </div>
          <p className="max-h-24 overflow-y-auto whitespace-pre-line leading-relaxed text-slate-700">
            {centerText || '(ไม่ได้กรอกคำอธิบาย)'}
          </p>
        </div>

        {/* ช่อง 2: เจ้าหน้าที่กลั่นกรองเบื้องต้น */}
        <div className="space-y-1.5 rounded-xl border border-indigo-100 bg-indigo-50/40 p-2.5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-indigo-900">2. เจ้าหน้าที่กลั่นกรอง</span>
            {hideStaffScore ? (
              <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600">ซ่อนคะแนน</span>
            ) : (
              <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-extrabold text-indigo-800">
                เสนอ {fmtScore(staffScore)}/{item.maxScore}
              </span>
            )}
          </div>
          {staffEntry?.passed_rubrics && staffEntry.passed_rubrics.length > 0 && item.rubric && (
            <ul className="space-y-0.5 text-[11px] text-emerald-800">
              {staffEntry.passed_rubrics.map((idx) =>
                item.rubric?.[idx] ? <li key={idx}>✓ {item.rubric[idx]}</li> : null
              )}
            </ul>
          )}
          <p className="whitespace-pre-line leading-relaxed text-slate-700">
            {staffEntry?.evidence_note || '(เจ้าหน้าที่ยังไม่ได้ระบุเหตุผลประกอบ)'}
          </p>
        </div>

        {/* ช่อง 3: ความเห็นอนุกรรมการ & มติคะแนนที่ประชุม */}
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/30 p-2.5 lg:col-span-4">
          <span className="block font-bold text-emerald-950">3. มติคะแนนที่ประชุมขั้นที่ 1</span>

          {assessorFeedbacks.length > 0 && (
            <div className="space-y-1 rounded-lg border border-slate-200 bg-white p-2">
              <p className="text-[10px] font-bold text-slate-500">ความเห็นอนุกรรมการล่วงหน้า ({assessorFeedbacks.length} ท่าน):</p>
              {assessorFeedbacks.map((fb, idx) => {
                const diff = fb.stance === 'disagree' || (staffScore !== null && fb.score !== null && Number(fb.score) !== Number(staffScore));
                return (
                  <div key={idx} className={`rounded-md px-2 py-1 text-[11px] ${diff ? 'bg-amber-50 text-amber-950' : 'bg-slate-50 text-slate-700'}`}>
                    <strong>{fb.assessor_name}:</strong> {diff ? `เห็นต่าง → เสนอ ${fmtScore(fb.score)}` : `เห็นด้วย (${fmtScore(fb.score)})`}
                    {fb.comment ? <span className="block text-slate-600">“{fb.comment}”</span> : null}
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={locked || staffScore === null}
              onClick={() => onChange({ decision: 'agree_staff', score: staffScore })}
              className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-40 ${
                resolution.decision === 'agree_staff' && resolution.score !== null
                  ? 'bg-emerald-600 text-white'
                  : 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>เห็นชอบตามเจ้าหน้าที่{!hideStaffScore && staffScore !== null ? ` (${fmtScore(staffScore)})` : ''}</span>
            </button>
            <button
              type="button"
              disabled={locked}
              onClick={() => onChange({ decision: 'voted', score: resolution.score ?? staffScore })}
              className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-40 ${
                isCustomDecision
                  ? 'bg-amber-600 text-white'
                  : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-50'
              }`}
            >
              <Scale className="h-3.5 w-3.5" /><span>ปรับคะแนน / ลงมติ</span>
            </button>
          </div>

          {(isCustomDecision || staffScore === null) && (
            <div className="space-y-1.5 pt-1">
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  disabled={locked}
                  value={resolution.score === null || resolution.score === undefined ? '' : String(resolution.score)}
                  onChange={(e) => onChange({ decision: isCustomDecision ? resolution.decision : 'adjusted', score: e.target.value === '' ? null : Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-base font-bold text-emerald-800 sm:text-xs disabled:bg-slate-100"
                >
                  <option value="">-- คะแนนมติ --</option>
                  {opts.map((n) => (
                    <option key={n} value={String(n)}>{Number.isInteger(n) ? n : n.toFixed(1)} คะแนน</option>
                  ))}
                </select>
                <input
                  type="text"
                  disabled={locked}
                  value={resolution.vote_summary || ''}
                  onChange={(e) => onChange({ vote_summary: e.target.value })}
                  placeholder="มติ เช่น เอกฉันท์ / 5:2"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-base sm:text-xs disabled:bg-slate-100"
                />
              </div>
              <input
                type="text"
                disabled={locked}
                value={resolution.resolution_note || ''}
                onChange={(e) => onChange({ resolution_note: e.target.value })}
                placeholder="เหตุผลประกอบมติที่ประชุม..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-xs disabled:bg-slate-100"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
