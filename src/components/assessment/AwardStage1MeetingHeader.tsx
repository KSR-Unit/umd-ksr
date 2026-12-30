'use client';

import React from 'react';
import { CheckCheck, Eye, EyeOff, Printer } from 'lucide-react';
import type { Stage1SubmissionRecord } from '@/types/awardStage1';
import { formatThaiDate } from '@/utils/formatters';

function fmtScore(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '-';
  const num = Number(n);
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export function AwardStage1MeetingHeader({
  record,
  maxTotal,
  totalItemsCount,
  decidedCount,
  finalTotal,
  passScore,
  activeConflicts,
  meetingNo,
  meetingDate,
  hideStaffScore,
  onlyConflicts,
  rowLocked,
  onMeetingNoChange,
  onMeetingDateChange,
  onToggleHideStaff,
  onToggleConflicts,
  onBulkAgree,
  onOpenPrint,
}: {
  record: Stage1SubmissionRecord;
  maxTotal: number;
  totalItemsCount: number;
  decidedCount: number;
  finalTotal: number;
  passScore: number;
  activeConflicts: number;
  meetingNo: string;
  meetingDate: string;
  hideStaffScore: boolean;
  onlyConflicts: boolean;
  rowLocked: boolean;
  onMeetingNoChange: (v: string) => void;
  onMeetingDateChange: (v: string) => void;
  onToggleHideStaff: () => void;
  onToggleConflicts: () => void;
  onBulkAgree: () => void;
  onOpenPrint: () => void;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">[{record.unit_code}] {record.center_name}</h3>
          <p className="text-xs text-slate-500">
            ผู้กลั่นกรองเบื้องต้น: {record.staff_screened_by_name || 'ยังไม่กลั่นกรอง'}
            {record.stage1_resolved_at ? ` • รับรองมติล่าสุดเมื่อ ${formatThaiDate(record.stage1_resolved_at)} โดย ${record.stage1_resolved_by_name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onToggleHideStaff} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100">
            {hideStaffScore ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            <span>{hideStaffScore ? 'แสดงคะแนนเจ้าหน้าที่' : 'ซ่อนคะแนนเจ้าหน้าที่'}</span>
          </button>
          <button type="button" onClick={onOpenPrint} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100">
            <Printer className="h-4 w-4" /><span>พิมพ์เอกสารประชุม</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3 text-xs">
          <p className="text-blue-700">1. ศูนย์ประเมินตนเอง</p>
          <p className="text-xl font-extrabold text-blue-950">{fmtScore(record.total_score)} / {maxTotal}</p>
        </div>
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 text-xs">
          <p className="text-indigo-700">2. เจ้าหน้าที่กลั่นกรอง</p>
          <p className="text-xl font-extrabold text-indigo-950">
            {hideStaffScore ? 'ซ่อนชั่วคราว' : `${fmtScore(record.staff_screened_score)} / ${maxTotal}`}
          </p>
        </div>
        <div className={`rounded-xl border p-3 text-xs ${finalTotal >= passScore ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
          <p className="font-bold text-slate-700">3. มติคะแนนขั้นที่ 1 ({decidedCount}/{totalItemsCount} ข้อ)</p>
          <p className={`text-xl font-extrabold ${finalTotal >= passScore ? 'text-emerald-800' : 'text-amber-900'}`}>
            {fmtScore(finalTotal)} / {maxTotal}
            <span className="ml-2 text-xs">{finalTotal >= passScore ? `ผ่านเข้า Site Visit (${passScore}+)` : `ต่ำกว่าเกณฑ์ ${passScore}`}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs font-bold text-slate-700">ครั้งที่ประชุม *</label>
          <input type="text" disabled={rowLocked} value={meetingNo} onChange={(e) => onMeetingNoChange(e.target.value)} placeholder="เช่น 1/2570" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs disabled:bg-slate-100" />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs font-bold text-slate-700">วันที่ประชุม *</label>
          <input type="date" disabled={rowLocked} value={meetingDate} onChange={(e) => onMeetingDateChange(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs disabled:bg-slate-100" />
        </div>
        <div className="flex flex-wrap items-end justify-end gap-2 sm:col-span-6">
          <button type="button" onClick={onToggleConflicts} className={`min-h-10 rounded-xl px-3 py-1.5 text-xs font-bold ${onlyConflicts ? 'bg-amber-600 text-white' : 'border border-amber-300 bg-amber-50 text-amber-900'}`}>
            {onlyConflicts ? `แสดงทุกข้อ (${totalItemsCount})` : `เฉพาะข้อเห็นต่าง (${activeConflicts})`}
          </button>
          {!rowLocked && (
            <button type="button" onClick={onBulkAgree} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
              <CheckCheck className="h-4 w-4" /><span>เห็นชอบตามเจ้าหน้าที่ (ข้อไม่เห็นต่าง)</span>
            </button>
          )}
        </div>
      </div>

      {record.staff_screening_summary && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs text-indigo-950">
          <strong>ข้อสังเกตภาพรวมจากเจ้าหน้าที่กลั่นกรอง:</strong> {record.staff_screening_summary}
        </div>
      )}
    </div>
  );
}
