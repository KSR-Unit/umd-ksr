'use client';

import React from 'react';
import { ClipboardCheck, ExternalLink } from 'lucide-react';
import { getAllowedScoreOptions, type AwardCriterionItem } from '@/config/awardCriteria';
import type { StaffScreeningEntry } from '@/types/awardStage1';

function fmtScore(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '-';
  const num = Number(n);
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export function AwardStaffScreeningRow({
  item,
  centerAns,
  entry,
  locked,
  onUpdate,
  onToggleRubric,
}: {
  item: AwardCriterionItem;
  centerAns: { score?: number | null; desc?: string; summary?: string; file_url?: string | null };
  entry: StaffScreeningEntry;
  locked: boolean;
  onUpdate: (patch: Partial<StaffScreeningEntry>) => void;
  onToggleRubric: (idx: number) => void;
}) {
  const opts = getAllowedScoreOptions(item);
  const centerText = centerAns.desc || centerAns.summary || '';

  return (
    <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs lg:grid-cols-12">
      <div className="space-y-2 rounded-xl border border-blue-100 bg-white p-3 lg:col-span-5">
        <div className="flex items-start justify-between gap-2">
          <p className="font-bold leading-relaxed text-slate-900">{item.title}</p>
          <span className="shrink-0 rounded-lg bg-blue-100 px-2 py-0.5 font-bold text-blue-800">เต็ม {item.maxScore}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-slate-100 py-1.5">
          <span className="font-bold text-blue-800">ศูนย์ประเมินตนเอง: {fmtScore(centerAns.score)} / {item.maxScore}</span>
          {centerAns.file_url ? (
            <a href={centerAns.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700 hover:bg-emerald-100">
              <ExternalLink className="h-3.5 w-3.5" /><span>เปิดหลักฐานแนบ</span>
            </a>
          ) : (
            <span className="text-rose-600">ไม่มีลิงก์หลักฐานแนบ</span>
          )}
        </div>
        <p className="whitespace-pre-line leading-relaxed text-slate-700">{centerText || '(ศูนย์ไม่ได้กรอกคำอธิบายเพิ่มเติม)'}</p>
      </div>

      <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-white p-3 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 font-bold text-indigo-900">
            <ClipboardCheck className="h-4 w-4 text-indigo-600" />ผลการกลั่นกรองของเจ้าหน้าที่
          </span>
          {!locked && centerAns.score !== null && centerAns.score !== undefined && (
            <button
              type="button"
              onClick={() => onUpdate({ score: Math.min(item.maxScore, Math.max(0, Number(centerAns.score))) })}
              className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
            >
              รับเท่าศูนย์ ({fmtScore(centerAns.score)})
            </button>
          )}
        </div>

        {item.rubric && item.rubric.length > 0 && (
          <div className="space-y-1 rounded-xl border border-slate-100 bg-slate-50 p-2.5">
            <p className="text-[11px] font-bold text-slate-600">ติ๊กเกณฑ์คะแนนย่อยที่ตรวจพบหลักฐานชัดเจน:</p>
            {item.rubric.map((r, idx) => (
              <label key={idx} className="flex cursor-pointer items-start gap-2 text-[11px] leading-snug text-slate-700">
                <input
                  type="checkbox"
                  disabled={locked}
                  checked={entry.passed_rubrics.includes(idx)}
                  onChange={() => onToggleRubric(idx)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded"
                />
                <span>{r}</span>
              </label>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label className="mb-1 block font-bold text-slate-700">คะแนนกลั่นกรอง</label>
            <select
              disabled={locked}
              value={entry.score === null || entry.score === undefined ? '' : String(entry.score)}
              onChange={(e) => onUpdate({ score: e.target.value === '' ? null : Number(e.target.value) })}
              className="w-full rounded-xl border border-indigo-300 bg-white px-2.5 py-2 text-base font-bold text-indigo-800 sm:text-xs disabled:bg-slate-100"
            >
              <option value="">-- เลือกคะแนน --</option>
              {opts.map((n) => (
                <option key={n} value={String(n)}>{Number.isInteger(n) ? n : n.toFixed(1)} คะแนน</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-8">
            <label className="mb-1 block font-bold text-slate-700">เหตุผลอ้างอิงเกณฑ์และหลักฐาน (รายงานต่อคณะอนุกรรมการ)</label>
            <textarea
              rows={2}
              disabled={locked}
              value={entry.evidence_note}
              onChange={(e) => onUpdate({ evidence_note: e.target.value })}
              placeholder="ระบุว่าตรวจพบหลักฐานใด หรือขาดหลักฐานส่วนใดจึงเสนอให้คะแนนเท่านี้..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base sm:text-xs disabled:bg-slate-100"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
