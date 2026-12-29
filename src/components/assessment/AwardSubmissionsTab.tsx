'use client';

import React, { useState } from 'react';
import { Award, Eye, Mail, RotateCcw } from 'lucide-react';
import { formatThaiDate } from '@/utils/formatters';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { PostalSubmissionModal } from './PostalSubmissionModal';

export function AwardSubmissionsTab({
  targetYear,
  submissions,
  totalCriteriaCount,
  totalCriteriaMax,
  passScore,
  locked,
  onReturnForEdit,
  onInspect,
  onRefresh,
}: {
  targetYear: string;
  submissions: any[];
  totalCriteriaCount: number;
  totalCriteriaMax: number;
  passScore: number;
  locked: boolean;
  onReturnForEdit: (sub: any) => void;
  onInspect: (sub: any) => void;
  onRefresh: () => void;
}) {
  const [postalModalOpen, setPostalModalOpen] = useState(false);
  const [channelFilter, setChannelFilter] = useState<'all' | 'online' | 'paper'>('all');

  const filtered = submissions.filter((s) => {
    if (channelFilter === 'online') return !s.submission_channel || s.submission_channel === 'online';
    if (channelFilter === 'paper') return s.submission_channel === 'postal' || s.submission_channel === 'walkin';
    return true;
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: `ทั้งหมด (${submissions.length.toLocaleString('th-TH')})` },
            { id: 'online', label: `ยื่นออนไลน์ (${submissions.filter((s) => !s.submission_channel || s.submission_channel === 'online').length.toLocaleString('th-TH')})` },
            { id: 'paper', label: `ไปรษณีย์ / ยื่นเอง (${submissions.filter((s) => s.submission_channel === 'postal' || s.submission_channel === 'walkin').length.toLocaleString('th-TH')})` },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setChannelFilter(btn.id as any)}
              className={`min-h-10 rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                channelFilter === btn.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">
          ยังไม่มีศูนย์ยื่นใบสมัครในรอบปี {targetYear}
        </div>
      ) : (
        filtered.map((sub) => {
          const score = Number(sub.total_score) || 0;
          const pass = score >= passScore;
          const provLabel = sub.app_user_profiles?.province ? formatThaiArea(null, null, sub.app_user_profiles.province, true) : '';
          return (
            <div key={sub.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${sub.status === 'Submitted' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                    {sub.status === 'Submitted' ? 'ส่งแล้ว' : 'ฉบับร่าง'}
                  </span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                    {sub.submission_channel === 'postal' ? 'ไปรษณีย์' : sub.submission_channel === 'walkin' ? 'ยื่นด้วยตนเอง' : 'ออนไลน์'}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${pass ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                    ประเมินตนเอง {Number.isInteger(score) ? score : score.toFixed(2)} / {totalCriteriaMax}
                  </span>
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
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!locked && sub.status === 'Submitted' && (!sub.submission_channel || sub.submission_channel === 'online') && (
                  <button type="button" onClick={() => onReturnForEdit(sub)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
                    <RotateCcw className="h-3.5 w-3.5" /><span>ส่งกลับแก้ไข</span>
                  </button>
                )}
                <button type="button" onClick={() => onInspect(sub)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
                  <Eye className="h-4 w-4" /><span>เปิดตรวจ {totalCriteriaCount} ข้อ</span>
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
    </div>
  );
}
