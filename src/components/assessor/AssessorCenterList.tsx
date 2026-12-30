'use client';

import React from 'react';
import { Building2, CheckCircle2, ClipboardCheck, Clock, FileEdit, MapPin, Video } from 'lucide-react';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { formatThaiDate } from '@/utils/formatters';

export interface AssessorAssignmentItem {
  id: string;
  assessment_id: string;
  stage: 'stage1_doc' | 'stage2_site_visit';
  visit_mode: 'online' | 'onsite' | null;
  visit_date: string | null;
  status: 'assigned' | 'in_progress' | 'submitted';
  submission: {
    id: string;
    unit_code: string;
    year: string;
    center_name: string;
    subdistrict: string;
    district: string;
    province: string;
    total_score: number;
    criteria: Record<string, { score: number | null; desc: string; file_url: string }>;
    submission_channel: string;
    postal_tracking_no: string | null;
    postal_received_date: string | null;
    postal_attachment_url: string | null;
    previously_awarded: boolean;
    previous_award_year: string | null;
    continuation_note: string | null;
    certified_by_name: string | null;
    stage1_avg_score: number | null;
    staff_screening?: Record<string, { score: number | null; passed_rubrics?: number[]; evidence_note?: string }> | null;
    staff_screened_score?: number | null;
    staff_screening_status?: string | null;
    staff_screening_summary?: string | null;
    staff_screened_by_name?: string | null;
  };
  my_review: {
    id: string;
    conflict_declared: boolean;
    criteria_scores: Record<string, { score: number | null; comment?: string; stance?: 'agree_staff' | 'disagree' }>;
    total_score: number;
    strengths: string | null;
    recommendations: string | null;
    evidence_url: string | null;
    status: 'draft' | 'submitted';
  } | null;
}

export function AssessorCenterList({
  items,
  onSelect,
}: {
  items: AssessorAssignmentItem[];
  onSelect: (item: AssessorAssignmentItem) => void;
}) {
  const stage1 = items.filter((i) => i.stage === 'stage1_doc');
  const stage2 = items.filter((i) => i.stage === 'stage2_site_visit');

  const renderGroup = (title: string, subtitle: string, list: AssessorAssignmentItem[]) => (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-bold text-slate-900">{title} ({list.length.toLocaleString('th-TH')} ศูนย์)</h2>
        <p className="text-xs text-slate-500">{subtitle}</p>
      </div>
      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          ยังไม่มีศูนย์ที่ได้รับมอบหมายในขั้นนี้
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.map((item) => {
            const sub = item.submission;
            const rev = item.my_review;
            const isSubmitted = item.status === 'submitted';
            const isDraft = item.status === 'in_progress' || rev?.status === 'draft';
            return (
              <div key={item.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                      <div>
                        <p className="text-sm font-bold text-slate-900">{sub.unit_code}</p>
                        <p className="text-xs font-semibold text-slate-700">{sub.center_name}</p>
                      </div>
                    </div>
                    {isSubmitted ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />ส่งแล้ว ({rev?.total_score ?? 0}/100)
                      </span>
                    ) : isDraft ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                        <FileEdit className="h-3.5 w-3.5" />ฉบับร่าง ({rev?.total_score ?? 0}/100)
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                        <Clock className="h-3.5 w-3.5" />รอตรวจ
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-500">{formatThaiArea(sub.subdistrict, sub.district, sub.province, true)}</p>

                  <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-semibold">
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-slate-700">
                      ประเมินตนเอง {sub.total_score}/100
                    </span>
                    {item.stage === 'stage1_doc' && sub.staff_screened_score !== null && sub.staff_screened_score !== undefined && (
                      <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-indigo-800">
                        เจ้าหน้าที่กลั่นกรอง {sub.staff_screened_score}/100
                      </span>
                    )}
                    {sub.submission_channel !== 'online' && (
                      <span className="rounded-lg bg-purple-50 px-2 py-0.5 text-purple-800">
                        {sub.submission_channel === 'postal' ? 'ส่งไปรษณีย์' : 'ยื่นด้วยตนเอง'}
                      </span>
                    )}
                    {item.stage === 'stage2_site_visit' && item.visit_mode && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-0.5 text-indigo-800">
                        {item.visit_mode === 'online' ? <Video className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}
                        {item.visit_mode === 'online' ? 'Online' : 'Onsite'}
                        {item.visit_date ? ` • ${formatThaiDate(item.visit_date, true)}` : ''}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                    isSubmitted
                      ? 'border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>{isSubmitted ? 'เปิดดูผลคะแนนที่ส่งแล้ว' : isDraft ? 'ตรวจประเมินต่อ' : 'เริ่มตรวจประเมิน'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-6">
      {renderGroup('ขั้นที่ 1: ตรวจเกณฑ์เอกสาร (เต็ม 100 คะแนน • ผ่านตั้งแต่ 65 คะแนน)', 'เปรียบเทียบผลประเมินตนเองและหลักฐานของศูนย์ทั้ง 16 ข้อย่อย', stage1)}
      {renderGroup('ขั้นที่ 2: ตรวจผลงานเชิงประจักษ์ Site Visit Review (เริ่มนับใหม่ 100 คะแนน)', 'ประเมิน 4 ด้าน (25 + 35 + 25 + 15) • 65–74 ชมเชย / 75–84 ดี / 85+ ดีเด่น', stage2)}
    </div>
  );
}
