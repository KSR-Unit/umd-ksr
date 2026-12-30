'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, History, Loader2, Lock, Save, Unlock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import type { AwardCriteriaSection } from '@/config/awardCriteria';
import type { Stage1ResolutionEntry, Stage1SubmissionRecord } from '@/types/awardStage1';
import { formatThaiDate } from '@/utils/formatters';
import { AwardStage1CriterionRow, type ItemAssessorFeedback } from './AwardStage1CriterionRow';
import { AwardStage1MeetingHeader } from './AwardStage1MeetingHeader';
import { AwardStage1PrintModal } from './AwardStage1PrintModal';

function fmtScore(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '-';
  const num = Number(n);
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export function AwardStage1MeetingTab({
  targetYear,
  criteriaSections,
  passScore,
  locked = false,
  onResolvedChange,
}: {
  targetYear: string;
  criteriaSections: AwardCriteriaSection[];
  passScore: number;
  locked?: boolean;
  onResolvedChange?: () => void;
}) {
  const { toast } = useFeedback();
  const [records, setRecords] = useState<Stage1SubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [hideStaffScore, setHideStaffScore] = useState(false);
  const [onlyConflicts, setOnlyConflicts] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);

  const [resMap, setResMap] = useState<Record<string, Stage1ResolutionEntry>>({});
  const [meetingNo, setMeetingNo] = useState('');
  const [meetingDate, setMeetingDate] = useState('');
  const [meetingNote, setMeetingNote] = useState('');

  const callApi = useCallback(async (method: 'GET' | 'POST', body?: Record<string, any>) => {
    const { data: sess } = await supabase.auth.getSession();
    const url = method === 'GET' ? `/api/award/stage1-resolution?year=${encodeURIComponent(targetYear)}` : '/api/award/stage1-resolution';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
    return json;
  }, [targetYear]);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const json = await callApi('GET');
      const list = (json.records || []) as Stage1SubmissionRecord[];
      setRecords(list);
      setSelectedId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0]?.id || ''));
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'โหลดข้อมูลห้องประชุมไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [callApi, toast]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  const activeRec = useMemo(() => records.find((r) => r.id === selectedId) || null, [records, selectedId]);
  const allItems = useMemo(() => criteriaSections.flatMap((s) => s.items), [criteriaSections]);
  const maxTotal = useMemo(() => allItems.reduce((s, i) => s + i.maxScore, 0), [allItems]);

  useEffect(() => {
    if (!activeRec) return;
    setResMap({ ...(activeRec.stage1_resolution || {}) });
    setMeetingNo(activeRec.stage1_meeting_no || '');
    setMeetingDate(activeRec.stage1_meeting_date ? String(activeRec.stage1_meeting_date).slice(0, 10) : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date()));
    setMeetingNote(activeRec.stage1_meeting_note || '');
  }, [activeRec]);

  const getFeedbacksForItem = useCallback((rec: Stage1SubmissionRecord, itemId: string): ItemAssessorFeedback[] => {
    return (rec.assessor_reviews || [])
      .map((rev) => {
        const entry = rev.criteria_scores?.[itemId];
        if (!entry || (entry.score === null && !entry.comment && !entry.stance)) return null;
        return { assessor_name: rev.assessor_name, score: entry.score ?? null, stance: entry.stance, comment: entry.comment, status: rev.status };
      })
      .filter(Boolean) as ItemAssessorFeedback[];
  }, []);

  const countConflictsForRec = useCallback((rec: Stage1SubmissionRecord) => {
    return allItems.filter((it) => {
      const stScore = rec.staff_screening?.[it.id]?.score ?? null;
      return getFeedbacksForItem(rec, it.id).some((f) => f.stance === 'disagree' || (stScore !== null && f.score !== null && Number(f.score) !== Number(stScore)));
    }).length;
  }, [allItems, getFeedbacksForItem]);

  const { decidedCount, finalTotal } = useMemo(() => {
    let decided = 0;
    let sum = 0;
    for (const it of allItems) {
      const sc = resMap[it.id]?.score;
      if (sc !== null && sc !== undefined && !Number.isNaN(Number(sc))) { decided += 1; sum += Number(sc); }
    }
    return { decidedCount: decided, finalTotal: Number(sum.toFixed(2)) };
  }, [allItems, resMap]);

  const handleBulkAgreeNonConflict = () => {
    if (!activeRec) return;
    let applied = 0;
    setResMap((prev) => {
      const next = { ...prev };
      for (const it of allItems) {
        const stScore = activeRec.staff_screening?.[it.id]?.score;
        if (stScore === null || stScore === undefined) continue;
        const conflict = getFeedbacksForItem(activeRec, it.id).some((f) => f.stance === 'disagree' || (f.score !== null && Number(f.score) !== Number(stScore)));
        if (conflict) continue;
        next[it.id] = { ...(next[it.id] || {}), decision: 'agree_staff', score: Number(stScore) };
        applied += 1;
      }
      return next;
    });
    toast(applied > 0 ? `เห็นชอบตามเจ้าหน้าที่ ${applied} ข้อที่ไม่มีข้อเห็นต่างแล้ว` : 'ยังไม่มีคะแนนเจ้าหน้าที่กลั่นกรองให้คัดลอก', applied > 0 ? 'success' : 'error');
  };

  const handleSave = async (action: 'save_draft' | 'resolve') => {
    if (!activeRec) return;
    setSaving(true);
    try {
      await callApi('POST', { action, assessment_id: activeRec.id, stage1_resolution: resMap, stage1_meeting_no: meetingNo, stage1_meeting_date: meetingDate, stage1_meeting_note: meetingNote });
      toast(action === 'resolve' ? `รับรองมติขั้นที่ 1 ศูนย์ ${activeRec.unit_code} เรียบร้อยแล้ว` : 'บันทึกฉบับร่างมติที่ประชุมแล้ว');
      await loadRecords();
      onResolvedChange?.();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'บันทึกมติไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUnlock = async () => {
    if (!activeRec) return;
    const reason = window.prompt('กรุณาระบุเหตุผลการปลดล็อกมติขั้นที่ 1 (ระบบจะเก็บประวัติการแก้ไขไว้ตรวจสอบ):');
    if (!reason?.trim()) return;
    setSaving(true);
    try {
      await callApi('POST', { action: 'unlock', assessment_id: activeRec.id, reason: reason.trim() });
      toast('ปลดล็อกมติขั้นที่ 1 แล้ว สามารถแก้ไขและรับรองมติใหม่ได้');
      await loadRecords();
      onResolvedChange?.();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'ปลดล็อกไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">กำลังโหลดห้องประชุมลงมติขั้นที่ 1...</div>;
  if (records.length === 0) {
    return <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">ยังไม่มีศูนย์ที่ส่งใบสมัคร (สถานะส่งแล้ว) ในรอบปี {targetYear} สำหรับนำเข้าห้องประชุมลงมติขั้นที่ 1</div>;
  }

  const isResolved = activeRec?.stage1_resolution_status === 'resolved';
  const rowLocked = locked || isResolved;

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <p className="text-xs font-bold text-slate-700">เลือกศูนย์เพื่อพิจารณารายข้อในที่ประชุมคณะอนุกรรมการ ({records.length.toLocaleString('th-TH')} ศูนย์)</p>
        <div className="flex flex-wrap gap-2">
          {records.map((r) => {
            const conflicts = countConflictsForRec(r);
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`flex min-h-11 flex-col items-start rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                  r.id === activeRec?.id ? 'border-indigo-600 bg-indigo-50 text-indigo-950 ring-2 ring-indigo-200' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="font-bold">{r.unit_code} • {r.center_name}</span>
                <span className="mt-0.5 flex flex-wrap gap-1.5 text-[10px]">
                  <span className={r.staff_screening_status === 'completed' ? 'font-bold text-indigo-700' : 'text-amber-700'}>
                    {r.staff_screening_status === 'completed' ? `กลั่นกรอง ${fmtScore(r.staff_screened_score)}` : 'รอกลั่นกรอง'}
                  </span>
                  {conflicts > 0 && <span className="font-bold text-rose-700">• เห็นต่าง {conflicts} ข้อ</span>}
                  {r.stage1_resolution_status === 'resolved' && (
                    <span className={`font-bold ${r.stage1_passed ? 'text-emerald-700' : 'text-rose-700'}`}>
                      • มติ {fmtScore(r.stage1_avg_score)} ({r.stage1_passed ? 'ผ่าน' : 'ไม่ผ่าน'})
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeRec && (
        <div className="space-y-4">
          <AwardStage1MeetingHeader
            record={activeRec}
            maxTotal={maxTotal}
            totalItemsCount={allItems.length}
            decidedCount={decidedCount}
            finalTotal={finalTotal}
            passScore={passScore}
            activeConflicts={countConflictsForRec(activeRec)}
            meetingNo={meetingNo}
            meetingDate={meetingDate}
            hideStaffScore={hideStaffScore}
            onlyConflicts={onlyConflicts}
            rowLocked={rowLocked}
            onMeetingNoChange={setMeetingNo}
            onMeetingDateChange={setMeetingDate}
            onToggleHideStaff={() => setHideStaffScore((v) => !v)}
            onToggleConflicts={() => setOnlyConflicts((v) => !v)}
            onBulkAgree={handleBulkAgreeNonConflict}
            onOpenPrint={() => setPrintOpen(true)}
          />

          <div className="space-y-4">
            {criteriaSections.map((sec) => {
              const items = sec.items.filter((it) => {
                if (!onlyConflicts) return true;
                const stScore = activeRec.staff_screening?.[it.id]?.score ?? null;
                return getFeedbacksForItem(activeRec, it.id).some((f) => f.stance === 'disagree' || (stScore !== null && f.score !== null && Number(f.score) !== Number(stScore)));
              });
              if (items.length === 0) return null;
              return (
                <div key={sec.step} className="space-y-2.5">
                  <h4 className="text-sm font-bold text-indigo-950">{sec.title}</h4>
                  {items.map((it) => (
                    <AwardStage1CriterionRow
                      key={it.id}
                      item={it}
                      centerAns={activeRec.criteria?.[it.id] || {}}
                      staffEntry={activeRec.staff_screening?.[it.id]}
                      assessorFeedbacks={getFeedbacksForItem(activeRec, it.id)}
                      resolution={resMap[it.id] || { decision: 'agree_staff', score: null }}
                      hideStaffScore={hideStaffScore}
                      locked={rowLocked}
                      onChange={(patch) =>
                        setResMap((prev) => ({
                          ...prev,
                          [it.id]: { ...(prev[it.id] || { decision: 'agree_staff', score: null }), ...patch },
                        }))
                      }
                    />
                  ))}
                </div>
              );
            })}
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
            <label className="block space-y-1 font-bold text-slate-700">
              <span>บันทึกมติหรือข้อสั่งการภาพรวมของที่ประชุมคณะอนุกรรมการ</span>
              <textarea rows={2} disabled={rowLocked} value={meetingNote} onChange={(e) => setMeetingNote(e.target.value)} placeholder="เช่น ที่ประชุมมีมติเห็นชอบให้ผ่านเข้าสู่การตรวจประเมินขั้นที่ 2 (Site Visit Review)..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base font-normal sm:text-xs disabled:bg-slate-100" />
            </label>

            {activeRec.stage1_resolution_history.length > 0 && (
              <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="inline-flex items-center gap-1 font-bold text-slate-700"><History className="h-3.5 w-3.5" />ประวัติการรับรองและปลดล็อกมติ</p>
                {activeRec.stage1_resolution_history.map((h, idx) => (
                  <p key={idx} className="text-[11px] text-slate-600">
                    • {formatThaiDate(h.at)} — <strong>{h.action === 'resolved' ? 'รับรองมติ' : 'ปลดล็อกเพื่อแก้ไข'}</strong> โดย {h.actor_name}
                    {h.score !== undefined && h.score !== null ? ` (${fmtScore(h.score)} คะแนน)` : ''}
                    {h.reason ? ` • เหตุผล: ${h.reason}` : ''}
                  </p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              {isResolved ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-bold text-emerald-800">
                    <Lock className="h-4 w-4" />รับรองมติขั้นที่ 1 แล้ว ({fmtScore(activeRec.stage1_avg_score)}/{maxTotal})
                  </span>
                  {!locked && (
                    <button type="button" disabled={saving} onClick={handleUnlock} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
                      <Unlock className="h-4 w-4" /><span>ปลดล็อกเพื่อแก้ไขมติ</span>
                    </button>
                  )}
                </>
              ) : !locked ? (
                <div className="ml-auto flex flex-wrap gap-2">
                  <button type="button" disabled={saving} onClick={() => handleSave('save_draft')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}<span>บันทึกฉบับร่างมติ</span>
                  </button>
                  <button type="button" disabled={saving} onClick={() => handleSave('resolve')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50">
                    <CheckCircle2 className="h-4 w-4" /><span>รับรองมติขั้นที่ 1 ({fmtScore(finalTotal)}/{maxTotal})</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {printOpen && activeRec && (
        <AwardStage1PrintModal submission={activeRec} criteriaSections={criteriaSections} passScore={passScore} onClose={() => setPrintOpen(false)} />
      )}
    </div>
  );
}
