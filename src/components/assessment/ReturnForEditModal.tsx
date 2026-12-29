'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, Loader2, RotateCcw } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { supabase } from '@/lib/supabase';
import { formatThaiDate } from '@/utils/formatters';

function getTodayBangkokIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function ReturnForEditModal({
  submission,
  roundEndDate,
  onClose,
  onConfirm,
}: {
  submission: any | null;
  roundEndDate?: string;
  onClose: () => void;
  onConfirm: (payload: { returnDeadline: string; feedback: string }) => Promise<void>;
}) {
  const [deadline, setDeadline] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const [assessorWarn, setAssessorWarn] = useState<{ assigned: number; scored: number }>({ assigned: 0, scored: 0 });

  useEffect(() => {
    if (!submission) return;
    const today = getTodayBangkokIso();
    const existingDeadline = submission.return_deadline ? String(submission.return_deadline).slice(0, 10) : '';
    const defaultDeadline =
      existingDeadline && existingDeadline >= today
        ? existingDeadline
        : roundEndDate && roundEndDate >= today
          ? roundEndDate
          : addDaysIso(today, 3);
    setDeadline(defaultDeadline);
    setFeedback(String(submission.admin_feedback || ''));
    setAssessorWarn({ assigned: 0, scored: 0 });

    Promise.all([
      supabase.from('mediation_award_assignments').select('id', { count: 'exact', head: true }).eq('submission_id', submission.id),
      supabase.from('mediation_award_reviews').select('id', { count: 'exact', head: true }).eq('submission_id', submission.id),
    ])
      .then(([aRes, rRes]) => {
        setAssessorWarn({ assigned: aRes.count || 0, scored: rRes.count || 0 });
      })
      .catch(() => {});
  }, [submission, roundEndDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deadline || !feedback.trim()) return;
    setSaving(true);
    try {
      await onConfirm({ returnDeadline: deadline, feedback: feedback.trim() });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const isExtending = submission?.status === 'Draft' && Boolean(submission?.return_deadline);

  return (
    <ModalDialog
      open={Boolean(submission)}
      onClose={onClose}
      title={isExtending ? 'ขยายกำหนดวันส่งแก้ไขแบบประเมิน' : 'ส่งกลับแก้ไขแบบประเมิน (กำหนดวันส่งคืนรายศูนย์)'}
      maxWidthClass="max-w-lg"
    >
      {submission && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
            <p className="font-bold text-slate-900">
              [{submission.unit_code}] {submission.app_user_profiles?.name || submission.unit_code}
            </p>
            <p className="mt-0.5 text-slate-600">
              ระบบจะปรับสถานะเป็นฉบับร่างและอนุญาตให้ศูนย์นี้แก้ไขและส่งคืนได้เฉพาะรายนี้จนถึงวันที่กำหนด (ไม่กระทบวันปิดรับสมัครของศูนย์อื่น)
            </p>
          </div>

          {(assessorWarn.assigned > 0 || assessorWarn.scored > 0) && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>
                คำเตือน: ใบสมัครนี้ถูกมอบหมายให้คณะอนุกรรมการแล้ว ({assessorWarn.assigned} รายการ
                {assessorWarn.scored > 0 ? ` และมีผลให้คะแนนแล้ว ${assessorWarn.scored} รายการ` : ''}) หากตีกลับควรแจ้งอนุกรรมการให้ตรวจซ้ำหลังศูนย์ส่งใหม่
              </span>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="ret-deadline" className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <CalendarClock className="h-4 w-4 text-amber-600" />
              <span>กำหนดวันสุดท้ายที่อนุญาตให้ศูนย์แก้ไขและส่งคืน <span className="text-red-600">*</span></span>
            </label>
            <input
              id="ret-deadline"
              type="date"
              required
              min={getTodayBangkokIso()}
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900"
            />
            {deadline && (
              <p className="text-[11px] text-slate-500">
                ศูนย์จะสามารถแก้ไขและกดส่งคืนได้ถึงเวลา 23:59 น. ของวันที่ <strong>{formatThaiDate(deadline, true)}</strong>
              </p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="ret-feedback" className="block text-xs font-bold text-slate-800">
              เหตุผล / รายการที่ให้ศูนย์แก้ไข <span className="text-red-600">*</span>
            </label>
            <textarea
              id="ret-feedback"
              rows={3}
              required
              placeholder="เช่น กรุณาแนบไฟล์หลักฐานข้อ 2.2 และ 3.1 เพิ่มเติมให้ชัดเจน แล้วกดส่งแบบประเมินใหม่อีกครั้ง"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving || !deadline || !feedback.trim()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              <span>{isExtending ? 'บันทึกวันส่งแก้ไขใหม่' : 'ยืนยันส่งกลับแก้ไข'}</span>
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
