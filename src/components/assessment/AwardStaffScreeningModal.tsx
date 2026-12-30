'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircle2, CopyCheck, ExternalLink, Loader2, Save } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import type { AwardCriteriaSection } from '@/config/awardCriteria';
import type { StaffScreeningEntry } from '@/types/awardStage1';
import { AwardStaffScreeningRow } from './AwardStaffScreeningRow';

function fmtScore(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '-';
  const num = Number(n);
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export function AwardStaffScreeningModal({
  submission,
  criteriaSections,
  passScore,
  readOnly = false,
  onClose,
  onSaved,
}: {
  submission: any;
  criteriaSections: AwardCriteriaSection[];
  passScore: number;
  readOnly?: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { toast } = useFeedback();
  const [activeStep, setActiveStep] = useState<number>(criteriaSections[0]?.step || 1);
  const [screening, setScreening] = useState<Record<string, StaffScreeningEntry>>(() => ({
    ...((submission?.staff_screening as Record<string, StaffScreeningEntry>) || {}),
  }));
  const [summaryNote, setSummaryNote] = useState<string>(String(submission?.staff_screening_summary || ''));
  const [saving, setSaving] = useState(false);

  const allItems = useMemo(() => criteriaSections.flatMap((s) => s.items), [criteriaSections]);
  const centerCriteria = (submission?.criteria as Record<string, any>) || {};
  const isLocked = readOnly || submission?.stage1_resolution_status === 'resolved';

  const { filledCount, totalStaffScore, maxTotal } = useMemo(() => {
    let filled = 0;
    let sum = 0;
    let max = 0;
    for (const it of allItems) {
      max += it.maxScore;
      const sc = screening[it.id]?.score;
      if (sc !== null && sc !== undefined && !Number.isNaN(Number(sc))) {
        filled += 1;
        sum += Number(sc);
      }
    }
    return { filledCount: filled, totalStaffScore: Number(sum.toFixed(2)), maxTotal: max };
  }, [allItems, screening]);

  const updateItem = (itemId: string, patch: Partial<StaffScreeningEntry>) => {
    setScreening((prev) => ({
      ...prev,
      [itemId]: { ...(prev[itemId] || { score: null, passed_rubrics: [], evidence_note: '' }), ...patch },
    }));
  };

  const toggleRubric = (itemId: string, idx: number) => {
    const cur = screening[itemId]?.passed_rubrics || [];
    const next = cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx].sort((a, b) => a - b);
    updateItem(itemId, { passed_rubrics: next });
  };

  const copyEmptyFromCenter = () => {
    setScreening((prev) => {
      const next = { ...prev };
      for (const it of allItems) {
        if (next[it.id]?.score !== null && next[it.id]?.score !== undefined) continue;
        const cScore = centerCriteria[it.id]?.score;
        if (cScore !== null && cScore !== undefined && String(cScore) !== '') {
          next[it.id] = {
            score: Math.min(it.maxScore, Math.max(0, Number(cScore))),
            passed_rubrics: next[it.id]?.passed_rubrics || [],
            evidence_note: next[it.id]?.evidence_note || '',
          };
        }
      }
      return next;
    });
    toast('คัดลอกคะแนนประเมินตนเองลงช่องที่ยังว่างแล้ว กรุณาตรวจหลักฐานและบันทึกเหตุผลประกอบ');
  };

  const handleSave = async (complete: boolean) => {
    if (complete && filledCount < allItems.length) {
      toast(`กรุณาให้คะแนนกลั่นกรองให้ครบทั้ง ${allItems.length} ข้อ (ปัจจุบันกรอกแล้ว ${filledCount}/${allItems.length} ข้อ)`, 'error');
      return;
    }
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/award/stage1-screening', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify({ assessment_id: submission.id, staff_screening: screening, staff_screening_summary: summaryNote, complete }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'บันทึกผลกลั่นกรองไม่สำเร็จ');
      toast(complete ? 'บันทึกผลกลั่นกรองเบื้องต้นเสร็จสมบูรณ์ พร้อมนำเข้าประชุมคณะอนุกรรมการ' : 'บันทึกฉบับร่างผลกลั่นกรองเรียบร้อยแล้ว');
      await onSaved();
      onClose();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'บันทึกผลกลั่นกรองไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const currentSec = criteriaSections.find((s) => s.step === activeStep) || criteriaSections[0];
  const centerScore = Number(submission?.total_score) || 0;
  const diff = Number((totalStaffScore - centerScore).toFixed(2));

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={`กลั่นกรองเบื้องต้น (ขั้นที่ 1): [${submission.unit_code}] ${submission.app_user_profiles?.name || submission.center_name || ''}`}
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl bg-white px-3 py-2">
            <p className="text-slate-500">ศูนย์ประเมินตนเอง</p>
            <p className="text-lg font-extrabold text-slate-800">{fmtScore(centerScore)} / {maxTotal}</p>
          </div>
          <div className="rounded-xl bg-white px-3 py-2">
            <p className="text-indigo-700">เจ้าหน้าที่กลั่นกรอง ({filledCount}/{allItems.length} ข้อ)</p>
            <p className={`text-lg font-extrabold ${totalStaffScore >= passScore ? 'text-emerald-700' : 'text-amber-700'}`}>
              {fmtScore(totalStaffScore)} / {maxTotal}
              {filledCount > 0 && <span className="ml-1.5 text-xs font-bold text-slate-500">({diff > 0 ? `+${fmtScore(diff)}` : fmtScore(diff)})</span>}
            </p>
          </div>
          <div className="flex flex-col justify-between gap-1.5 rounded-xl bg-white px-3 py-2">
            <p className="text-slate-500">เกณฑ์ผ่านขั้นที่ 1: {passScore}+ คะแนน</p>
            {!isLocked && (
              <button type="button" onClick={copyEmptyFromCenter} className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100">
                <CopyCheck className="h-3.5 w-3.5" /><span>รับคะแนนเท่าศูนย์ข้อที่ยังว่าง</span>
              </button>
            )}
          </div>
        </div>

        {submission.postal_attachment_url && (
          <a href={submission.postal_attachment_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100">
            <ExternalLink className="h-4 w-4" /><span>เปิดไฟล์สแกนรูปเล่มเอกสารสมัคร (ไปรษณีย์ / ยื่นด้วยตนเอง)</span>
          </a>
        )}

        <div className="flex flex-wrap gap-1.5">
          {criteriaSections.map((sec) => {
            const doneInSec = sec.items.filter((i) => screening[i.id]?.score !== null && screening[i.id]?.score !== undefined).length;
            return (
              <button
                key={sec.step}
                type="button"
                onClick={() => setActiveStep(sec.step)}
                className={`min-h-10 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  sec.step === currentSec?.step ? 'bg-indigo-600 text-white shadow-xs' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                มิติที่ {sec.step} ({doneInSec}/{sec.items.length})
              </button>
            );
          })}
        </div>

        {currentSec && (
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-indigo-950">{currentSec.title}</h3>
            {currentSec.items.map((it) => (
              <AwardStaffScreeningRow
                key={it.id}
                item={it}
                centerAns={centerCriteria[it.id] || {}}
                entry={screening[it.id] || { score: null, passed_rubrics: [], evidence_note: '' }}
                locked={isLocked}
                onUpdate={(patch) => updateItem(it.id, patch)}
                onToggleRubric={(idx) => toggleRubric(it.id, idx)}
              />
            ))}
          </div>
        )}

        <label className="block space-y-1 rounded-2xl border border-slate-200 bg-white p-3 text-xs font-bold text-slate-700">
          <span>ข้อสังเกตภาพรวมของเจ้าหน้าที่สำหรับนำเสนอที่ประชุมคณะอนุกรรมการ</span>
          <textarea
            rows={2}
            disabled={isLocked}
            value={summaryNote}
            onChange={(e) => setSummaryNote(e.target.value)}
            placeholder="สรุปจุดเด่น ข้อสังเกตสำคัญ หรือประเด็นที่ขอให้ที่ประชุมร่วมพิจารณา..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base font-normal sm:text-xs disabled:bg-slate-100"
          />
        </label>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/95 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ปิดหน้าต่าง</button>
          {!isLocked && (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={saving} onClick={() => handleSave(false)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}<span>บันทึกฉบับร่าง</span>
              </button>
              <button type="button" disabled={saving} onClick={() => handleSave(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50">
                <CheckCircle2 className="h-4 w-4" /><span>กลั่นกรองเสร็จ พร้อมเข้าประชุม ({fmtScore(totalStaffScore)}/{maxTotal})</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
