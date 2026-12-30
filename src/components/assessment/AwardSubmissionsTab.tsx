'use client';

import React, { useState } from 'react';
import { Award, CalendarClock, ClipboardCheck, Eye, Mail, Printer, RotateCcw, Search } from 'lucide-react';
import { formatThaiDate } from '@/utils/formatters';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { PostalSubmissionModal } from './PostalSubmissionModal';
import { ReturnForEditModal } from './ReturnForEditModal';

function countFilledCriteria(criteria: unknown): number {
  if (!criteria || typeof criteria !== 'object') return 0;
  return Object.values(criteria as Record<string, any>).filter(
    (v) => v && v.score !== null && v.score !== undefined && String(v.score) !== ''
  ).length;
}

export function AwardSubmissionsTab({
  targetYear,
  roundEndDate,
  submissions,
  totalCriteriaCount,
  totalCriteriaMax,
  passScore,
  locked,
  onReturnForEdit,
  onInspect,
  onOpenScreening,
  onOpenPrint,
  onRefresh,
}: {
  targetYear: string;
  roundEndDate?: string;
  submissions: any[];
  totalCriteriaCount: number;
  totalCriteriaMax: number;
  passScore: number;
  locked: boolean;
  onReturnForEdit: (sub: any, payload: { returnDeadline: string; feedback: string }) => Promise<void>;
  onInspect: (sub: any) => void;
  onOpenScreening?: (sub: any) => void;
  onOpenPrint?: (sub: any) => void;
  onRefresh: () => void;
}) {
  const [postalModalOpen, setPostalModalOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState<any | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'pending_screen' | 'draft' | 'returned'>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | 'online' | 'paper'>('all');
  const [search, setSearch] = useState('');

  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());

  const submittedCount = submissions.filter((s) => s.status === 'Submitted').length;
  const pendingScreenCount = submissions.filter((s) => s.status === 'Submitted' && s.staff_screening_status !== 'completed').length;
  const returnedCount = submissions.filter((s) => s.status === 'Draft' && Boolean(s.return_deadline)).length;
  const draftOnlyCount = submissions.filter((s) => s.status !== 'Submitted' && !s.return_deadline).length;

  const filtered = submissions.filter((s) => {
    if (statusFilter === 'submitted' && s.status !== 'Submitted') return false;
    if (statusFilter === 'pending_screen' && !(s.status === 'Submitted' && s.staff_screening_status !== 'completed')) return false;
    if (statusFilter === 'returned' && !(s.status === 'Draft' && Boolean(s.return_deadline))) return false;
    if (statusFilter === 'draft' && !(s.status !== 'Submitted' && !s.return_deadline)) return false;
    if (channelFilter === 'online' && s.submission_channel && s.submission_channel !== 'online') return false;
    if (channelFilter === 'paper' && s.submission_channel !== 'postal' && s.submission_channel !== 'walkin') return false;
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${s.unit_code || ''} ${s.app_user_profiles?.name || ''} ${s.app_user_profiles?.province || ''} ${s.certified_by_name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="space-y-3">
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `ทั้งหมด (${submissions.length.toLocaleString('th-TH')})` },
              { id: 'submitted', label: `ส่งแล้ว (${submittedCount.toLocaleString('th-TH')})` },
              { id: 'pending_screen', label: `รอกลั่นกรอง (${pendingScreenCount.toLocaleString('th-TH')})` },
              { id: 'draft', label: `กำลังทำฉบับร่าง (${draftOnlyCount.toLocaleString('th-TH')})` },
              { id: 'returned', label: `ส่งกลับแก้ไข (${returnedCount.toLocaleString('th-TH')})` },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id as any)}
                className={`min-h-10 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                  statusFilter === btn.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {!locked && (
            <button type="button" onClick={() => setPostalModalOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700">
              <Mail className="h-4 w-4" /><span>+ บันทึกใบสมัครรูปเล่ม (ไปรษณีย์ / ยื่นด้วยตนเอง)</span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: 'ทุกช่องทาง' },
              { id: 'online', label: `ออนไลน์ (${submissions.filter((s) => !s.submission_channel || s.submission_channel === 'online').length.toLocaleString('th-TH')})` },
              { id: 'paper', label: `ไปรษณีย์ / ยื่นเอง (${submissions.filter((s) => s.submission_channel === 'postal' || s.submission_channel === 'walkin').length.toLocaleString('th-TH')})` },
            ].map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setChannelFilter(btn.id as any)}
                className={`min-h-9 rounded-lg border px-3 py-1 text-[11px] font-bold transition ${
                  channelFilter === btn.id ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="ค้นหารหัส / ชื่อศูนย์ / จังหวัด..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-base sm:text-xs"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
          ไม่พบศูนย์ในสถานะหรือเงื่อนไขที่เลือกสำหรับรอบปี {targetYear}
        </div>
      ) : (
        filtered.map((sub) => {
          const score = Number(sub.total_score) || 0;
          const pass = score >= passScore;
          const filledItems = countFilledCriteria(sub.criteria);
          const provLabel = sub.app_user_profiles?.province ? formatThaiArea(null, null, sub.app_user_profiles.province, true) : '';
          const isOnline = !sub.submission_channel || sub.submission_channel === 'online';
          const retDeadline = sub.return_deadline ? String(sub.return_deadline).slice(0, 10) : '';
          const isReturned = sub.status === 'Draft' && Boolean(retDeadline);
          const isOverdue = isReturned && todayIso > retDeadline;
          return (
            <div key={sub.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${sub.status === 'Submitted' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : isOverdue ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                    {sub.status === 'Submitted' ? 'ส่งแล้ว' : isOverdue ? 'เลยกำหนดแก้ไข' : isReturned ? 'ส่งกลับแก้ไข' : 'ฉบับร่าง'}
                  </span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                    {sub.submission_channel === 'postal' ? 'ไปรษณีย์' : sub.submission_channel === 'walkin' ? 'ยื่นด้วยตนเอง' : 'ออนไลน์'}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${pass ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                    ประเมินตนเอง {Number.isInteger(score) ? score : score.toFixed(2)} / {totalCriteriaMax}
                  </span>
                  {isOnline && (
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                      กรอกแล้ว {filledItems}/{totalCriteriaCount} ข้อ
                    </span>
                  )}
                  {isReturned && (
                    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${isOverdue ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                      <CalendarClock className="h-3 w-3" />ส่งคืนภายใน {formatThaiDate(retDeadline, true)}
                    </span>
                  )}
                  {sub.status === 'Submitted' && (
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                      sub.staff_screening_status === 'completed'
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                        : sub.staff_screening_status === 'in_progress'
                        ? 'border-sky-200 bg-sky-50 text-sky-800'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}>
                      {sub.staff_screening_status === 'completed'
                        ? `กลั่นกรองแล้ว ${Number.isInteger(Number(sub.staff_screened_score)) ? sub.staff_screened_score : Number(sub.staff_screened_score).toFixed(2)}/${totalCriteriaMax}`
                        : sub.staff_screening_status === 'in_progress'
                        ? `กำลังกลั่นกรอง (${sub.staff_screened_score ?? 0})`
                        : 'รอเจ้าหน้าที่กลั่นกรอง'}
                    </span>
                  )}
                  {sub.stage1_resolution_status === 'resolved' && (
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${sub.stage1_passed ? 'border-emerald-300 bg-emerald-100 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                      มติขั้นที่ 1: {sub.stage1_avg_score ?? '-'}/{totalCriteriaMax} ({sub.stage1_passed ? 'ผ่าน' : 'ไม่ผ่าน'})
                    </span>
                  )}
                  {sub.previously_awarded && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-bold text-purple-800">
                      <Award className="h-3 w-3" />เคยได้รับรางวัลปี {sub.previous_award_year || '-'}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  [{sub.unit_code}] {sub.app_user_profiles?.name || sub.unit_code} {provLabel ? `(${provLabel})` : ''}
                </p>
                <p className="text-xs text-slate-500">
                  ผู้รับรอง: {sub.certified_by_name || '-'} {sub.postal_tracking_no ? `• เลขรับ/พัสดุ: ${sub.postal_tracking_no}` : ''} • อัปเดต: {formatThaiDate(sub.updated_at)}
                </p>
                {isReturned && sub.admin_feedback && (
                  <p className="mt-1 text-xs font-medium text-amber-900">
                    หมายเหตุส่งกลับ: {sub.admin_feedback}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {sub.status === 'Submitted' && onOpenScreening && (
                  <button type="button" onClick={() => onOpenScreening(sub)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700">
                    <ClipboardCheck className="h-4 w-4" />
                    <span>{sub.staff_screening_status === 'completed' ? 'แก้ไขผลกลั่นกรอง' : 'กลั่นกรองเบื้องต้น'}</span>
                  </button>
                )}
                {sub.status === 'Submitted' && onOpenPrint && (
                  <button type="button" onClick={() => onOpenPrint(sub)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
                    <Printer className="h-4 w-4" /><span>พิมพ์สรุป</span>
                  </button>
                )}
                {!locked && isOnline && (sub.status === 'Submitted' || isReturned) && (
                  <button type="button" onClick={() => setReturnTarget(sub)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
                    <RotateCcw className="h-3.5 w-3.5" /><span>{isReturned ? 'ขยายวันส่งแก้ไข' : 'ส่งกลับแก้ไข'}</span>
                  </button>
                )}
                <button type="button" onClick={() => onInspect(sub)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
                  <Eye className="h-4 w-4" /><span>ดูคำตอบศูนย์</span>
                </button>
              </div>
            </div>
          );
        })
      )}

      <PostalSubmissionModal
        open={postalModalOpen}
        onClose={() => setPostalModalOpen(false)}
        targetYear={targetYear}
        onSaved={onRefresh}
      />

      <ReturnForEditModal
        submission={returnTarget}
        roundEndDate={roundEndDate}
        onClose={() => setReturnTarget(null)}
        onConfirm={(payload) => onReturnForEdit(returnTarget, payload)}
      />
    </div>
  );
}
