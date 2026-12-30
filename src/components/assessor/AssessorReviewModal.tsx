'use client';

import React, { useMemo, useState } from 'react';
import { Award, Check, CheckCheck, ExternalLink, Loader2, Save, Scale, Send, ShieldCheck } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { getAllowedScoreOptions, type AwardCriteriaSection } from '@/config/awardCriteria';
import { computeAwardTier, type AwardTierRule } from '@/config/awardStage2Criteria';
import type { AssessorAssignmentItem } from './AssessorCenterList';

export function AssessorReviewModal({
  item,
  criteriaSections,
  stage1PassScore,
  awardTiers,
  onClose,
  onSaved,
}: {
  item: AssessorAssignmentItem;
  criteriaSections: AwardCriteriaSection[];
  stage1PassScore: number;
  awardTiers: AwardTierRule[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const isStage2 = item.stage === 'stage2_site_visit';
  const readOnly = item.status === 'submitted';
  const rev = item.my_review;

  const [conflictDeclared, setConflictDeclared] = useState(Boolean(rev?.conflict_declared));
  const [scores, setScores] = useState<Record<string, { score: number | null; comment?: string; stance?: 'agree_staff' | 'disagree' }>>(rev?.criteria_scores || {});
  const [strengths, setStrengths] = useState(rev?.strengths || '');
  const [recommendations, setRecommendations] = useState(rev?.recommendations || '');
  const [evidenceUrl, setEvidenceUrl] = useState(rev?.evidence_url || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const staffScreening = !isStage2 ? item.submission.staff_screening || {} : {};
  const hasStaffScreening = !isStage2 && Object.values(staffScreening).some((s) => s?.score !== null && s?.score !== undefined);

  const allIds = useMemo(() => criteriaSections.flatMap((s) => s.items.map((i) => i.id)), [criteriaSections]);
  const completedCount = allIds.filter((id) => scores[id]?.score !== null && scores[id]?.score !== undefined).length;
  const totalScore = Number(
    allIds
      .reduce((sum, id) => {
        const n = Number(scores[id]?.score);
        return sum + (!Number.isNaN(n) && scores[id]?.score !== null && scores[id]?.score !== undefined ? n : 0);
      }, 0)
      .toFixed(2)
  );

  const setItemPatch = (id: string, patch: { score?: number | null; comment?: string; stance?: 'agree_staff' | 'disagree' }) => {
    setScores((prev) => ({
      ...prev,
      [id]: { score: prev[id]?.score ?? null, comment: prev[id]?.comment ?? '', stance: prev[id]?.stance, ...patch },
    }));
  };

  const agreeAllWithStaff = () => {
    if (!conflictDeclared) {
      setErrorMsg('กรุณากดยืนยันคำรับรองว่าไม่มีส่วนได้เสียก่อนให้คะแนน');
      return;
    }
    setScores((prev) => {
      const next = { ...prev };
      for (const id of allIds) {
        const stScore = staffScreening[id]?.score;
        if (stScore !== null && stScore !== undefined) {
          next[id] = { ...(next[id] || {}), score: Number(stScore), stance: 'agree_staff' };
        }
      }
      return next;
    });
    setErrorMsg('');
  };

  const handleSave = async (submitFinal: boolean) => {
    setErrorMsg('');
    if (submitFinal) {
      if (!conflictDeclared) {
        setErrorMsg('กรุณากดยืนยันคำรับรองว่าไม่มีส่วนได้เสียก่อนส่งผลคะแนน');
        return;
      }
      if (completedCount < allIds.length) {
        setErrorMsg(`กรุณาให้คะแนนให้ครบทั้ง ${allIds.length} ข้อ (ปัจจุบันกรอกแล้ว ${completedCount}/${allIds.length} ข้อ)`);
        return;
      }
      if (!window.confirm(`ยืนยันส่งผลคะแนนรวม ${totalScore}/100 คะแนน สำหรับศูนย์ ${item.submission.unit_code}?\nเมื่อส่งแล้วจะไม่สามารถแก้ไขได้จนกว่าเจ้าหน้าที่ปลดล็อก`)) {
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch('/api/assessor/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignment_id: item.id,
          conflict_declared: conflictDeclared,
          criteria_scores: scores,
          strengths,
          recommendations,
          evidence_url: evidenceUrl,
          submit_final: submitFinal,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || 'บันทึกผลคะแนนไม่สำเร็จ');
        return;
      }
      await onSaved();
      onClose();
    } catch {
      setErrorMsg('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setSaving(false);
    }
  };

  const stage2Tier = isStage2 ? computeAwardTier(totalScore, awardTiers) : null;

  return (
    <ModalDialog
      open
      onClose={onClose}
      title={`${isStage2 ? 'ขั้นที่ 2 Site Visit Review' : 'ขั้นที่ 1 ตรวจเอกสาร'}: ${item.submission.unit_code}`}
      maxWidthClass="max-w-4xl"
      headerActions={
        <div className="hidden items-center gap-2 text-xs font-bold sm:flex">
          <span className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-slate-700">
            ให้คะแนนแล้ว {completedCount}/{allIds.length}
          </span>
          <span className={`rounded-xl border px-3 py-1.5 ${totalScore >= stage1PassScore ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
            รวม {Number.isInteger(totalScore) ? totalScore : totalScore.toFixed(2)} / 100
          </span>
        </div>
      }
    >
      <div className="space-y-4">
        {/* ข้อมูลศูนย์ + ลิงก์รูปเล่มไปรษณีย์ + ประวัติเคยได้รับรางวัล */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
          <p className="text-sm font-bold text-slate-900">{item.submission.center_name}</p>
          <p className="mt-0.5 text-slate-600">
            ผู้รับรอง: {item.submission.certified_by_name || '-'} • คะแนนประเมินตนเอง: <strong>{item.submission.total_score}/100</strong>
            {!isStage2 && item.submission.staff_screened_score !== null && item.submission.staff_screened_score !== undefined
              ? ` • เจ้าหน้าที่กลั่นกรองเบื้องต้น: ${item.submission.staff_screened_score}/100`
              : ''}
            {item.submission.stage1_avg_score !== null && isStage2 ? ` • คะแนนขั้นที่ 1: ${item.submission.stage1_avg_score}/100` : ''}
          </p>
          {!isStage2 && item.submission.staff_screening_summary && (
            <div className="mt-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-indigo-950">
              <strong>สรุปผลการกลั่นกรองเบื้องต้นของเจ้าหน้าที่ ({item.submission.staff_screened_by_name || 'เจ้าหน้าที่'}):</strong> {item.submission.staff_screening_summary}
            </div>
          )}
          {!readOnly && hasStaffScreening && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2">
              <span className="text-emerald-950">ท่านสามารถกดเห็นด้วยตามผลกลั่นกรองเจ้าหน้าที่ทั้งหมด แล้วปรับแก้เฉพาะข้อที่เห็นต่างได้</span>
              <button type="button" onClick={agreeAllWithStaff} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700">
                <CheckCheck className="h-3.5 w-3.5" /><span>เห็นด้วยตามเจ้าหน้าที่ทั้งหมด</span>
              </button>
            </div>
          )}
          {item.submission.postal_attachment_url && (
            <a href={item.submission.postal_attachment_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 font-bold text-white hover:bg-blue-700">
              <ExternalLink className="h-3.5 w-3.5" /><span>เปิดไฟล์สแกนรูปเล่มเอกสารประกอบการสมัคร</span>
            </a>
          )}
          {item.submission.previously_awarded && (
            <div className="mt-2 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-purple-900">
              <strong>ข้อ 2.5 เคยได้รับรางวัลปี {item.submission.previous_award_year || '-'}:</strong> {item.submission.continuation_note || '-'}
            </div>
          )}
        </div>

        {/* คำรับรองไม่มีส่วนได้เสีย */}
        <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-xs leading-relaxed ${conflictDeclared ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950' : 'border-amber-300 bg-amber-50 text-amber-950'}`}>
          <input
            type="checkbox"
            disabled={readOnly}
            checked={conflictDeclared}
            onChange={(e) => setConflictDeclared(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded"
          />
          <span>
            <strong className="inline-flex items-center gap-1"><ShieldCheck className="h-4 w-4" />คำรับรองความโปร่งใส:</strong> ข้าพเจ้าขอรับรองว่าไม่มีส่วนได้เสียหรือความขัดแย้งทางผลประโยชน์กับศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนแห่งนี้ และจะตรวจประเมินอย่างเป็นธรรมตามหลักเกณฑ์
          </span>
        </label>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">{errorMsg}</div>
        )}

        {/* รายการตัวชี้วัด */}
        <div className="space-y-4">
          {criteriaSections.map((sec) => (
            <div key={sec.step} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="border-b border-slate-100 pb-2 text-sm font-bold text-blue-900">{sec.title}</h3>
              {sec.items.map((it) => {
                const centerAns = !isStage2 ? item.submission.criteria?.[it.id] : null;
                const myEntry = scores[it.id] || { score: null, comment: '' };
                const opts = getAllowedScoreOptions(it);
                return (
                  <div key={it.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold leading-relaxed text-slate-900">{it.title}</p>
                      <span className="shrink-0 rounded-lg bg-blue-100 px-2 py-0.5 font-bold text-blue-800">เต็ม {it.maxScore}</span>
                    </div>

                    {it.rubric && it.rubric.length > 0 && (
                      <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-slate-600">
                        {it.rubric.map((r, idx) => <li key={idx}>{r}</li>)}
                      </ul>
                    )}

                    {!isStage2 && centerAns && (
                      <div className="rounded-xl border border-blue-200 bg-white p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-blue-800">คำตอบของศูนย์ (ประเมินตนเอง: {centerAns.score ?? '-'} / {it.maxScore})</span>
                          {centerAns.file_url && (
                            <a href={centerAns.file_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-emerald-700 underline">
                              <ExternalLink className="h-3.5 w-3.5" />เปิดหลักฐานแนบ
                            </a>
                          )}
                        </div>
                        <p className="mt-1 whitespace-pre-line text-slate-700">{centerAns.desc || '(ศูนย์ไม่ได้กรอกคำอธิบายเพิ่มเติม)'}</p>
                      </div>
                    )}

                    {!isStage2 && staffScreening[it.id] && (
                      <div className="space-y-1.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-indigo-900">
                            ผลกลั่นกรองเบื้องต้นของเจ้าหน้าที่: {staffScreening[it.id].score ?? '-'} / {it.maxScore} คะแนน
                          </span>
                          {!readOnly && staffScreening[it.id].score !== null && staffScreening[it.id].score !== undefined && (
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                disabled={!conflictDeclared}
                                onClick={() => setItemPatch(it.id, { score: Number(staffScreening[it.id].score), stance: 'agree_staff' })}
                                className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-40 ${
                                  myEntry.stance === 'agree_staff' ? 'bg-emerald-600 text-white' : 'border border-emerald-300 bg-white text-emerald-800'
                                }`}
                              >
                                <Check className="h-3 w-3" /><span>เห็นด้วยตามเจ้าหน้าที่</span>
                              </button>
                              <button
                                type="button"
                                disabled={!conflictDeclared}
                                onClick={() => setItemPatch(it.id, { stance: 'disagree' })}
                                className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-40 ${
                                  myEntry.stance === 'disagree' ? 'bg-amber-600 text-white' : 'border border-amber-300 bg-white text-amber-900'
                                }`}
                              >
                                <Scale className="h-3 w-3" /><span>เห็นต่าง (เสนอปรับคะแนน)</span>
                              </button>
                            </div>
                          )}
                        </div>
                        {staffScreening[it.id].passed_rubrics && staffScreening[it.id].passed_rubrics!.length > 0 && it.rubric && (
                          <ul className="space-y-0.5 text-[11px] text-emerald-800">
                            {staffScreening[it.id].passed_rubrics!.map((idx) =>
                              it.rubric?.[idx] ? <li key={idx}>✓ {it.rubric[idx]}</li> : null
                            )}
                          </ul>
                        )}
                        <p className="whitespace-pre-line text-slate-700">{staffScreening[it.id].evidence_note || '(ไม่มีหมายเหตุเพิ่มเติม)'}</p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <label className="mb-1 block font-bold text-slate-700">คะแนนอนุกรรมการ</label>
                        {isStage2 ? (
                          <input
                            type="number"
                            disabled={readOnly || !conflictDeclared}
                            min={0}
                            max={it.maxScore}
                            step={it.scoreStep || 0.5}
                            value={myEntry.score ?? ''}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') { setItemPatch(it.id, { score: null }); return; }
                              const num = Math.max(0, Math.min(it.maxScore, Number(raw)));
                              setItemPatch(it.id, { score: Number.isNaN(num) ? null : num });
                            }}
                            placeholder={`0 - ${it.maxScore}`}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-blue-700 disabled:bg-slate-100"
                          />
                        ) : (
                          <select
                            disabled={readOnly || !conflictDeclared}
                            value={myEntry.score === null || myEntry.score === undefined ? '' : String(myEntry.score)}
                            onChange={(e) => {
                              const nextScore = e.target.value === '' ? null : Number(e.target.value);
                              const stScore = staffScreening[it.id]?.score;
                              const nextStance =
                                nextScore !== null && stScore !== null && stScore !== undefined
                                  ? Number(nextScore) === Number(stScore)
                                    ? 'agree_staff'
                                    : 'disagree'
                                  : myEntry.stance;
                              setItemPatch(it.id, { score: nextScore, stance: nextStance });
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-blue-700 disabled:bg-slate-100"
                          >
                            <option value="">-- เลือกคะแนน --</option>
                            {opts.map((n) => (
                              <option key={n} value={String(n)}>{Number.isInteger(n) ? n : n.toFixed(1)} คะแนน</option>
                            ))}
                          </select>
                        )}
                      </div>
                      <div className="sm:col-span-8">
                        <label className="mb-1 block font-bold text-slate-700">ความเห็น / เหตุผลประกอบ (ถ้ามี)</label>
                        <input
                          type="text"
                          disabled={readOnly || !conflictDeclared}
                          value={myEntry.comment || ''}
                          onChange={(e) => setItemPatch(it.id, { comment: e.target.value })}
                          placeholder="บันทึกจุดสังเกตหรือความครบถ้วนของหลักฐาน..."
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base disabled:bg-slate-100"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* สรุปจุดเด่น / ข้อเสนอแนะ / ลิงก์บันทึก Site Visit */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
          {isStage2 && stage2Tier && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-bold text-amber-950">
              <Award className="h-5 w-5 text-amber-600" />
              <span>ผลคะแนนขั้นที่ 2 ของท่าน: {totalScore} / 100 → ระดับเบื้องต้น: {stage2Tier}</span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 font-bold text-slate-700">
              <span>จุดเด่น / แนวปฏิบัติที่เป็นเลิศ (Best Practices)</span>
              <textarea rows={2} disabled={readOnly} value={strengths} onChange={(e) => setStrengths(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base font-normal disabled:bg-slate-100" />
            </label>
            <label className="space-y-1 font-bold text-slate-700">
              <span>ข้อเสนอแนะเพื่อการพัฒนาต่อยอด</span>
              <textarea rows={2} disabled={readOnly} value={recommendations} onChange={(e) => setRecommendations(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base font-normal disabled:bg-slate-100" />
            </label>
          </div>
          {isStage2 && (
            <label className="block space-y-1 font-bold text-slate-700">
              <span>ลิงก์ภาพถ่าย / บันทึกการตรวจ Site Visit (ถ้ามี)</span>
              <input type="url" disabled={readOnly} placeholder="https://drive.google.com/..." value={evidenceUrl} onChange={(e) => setEvidenceUrl(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base font-normal disabled:bg-slate-100" />
            </label>
          )}
        </div>

        {/* ปุ่มบันทึกฉบับร่าง / ยืนยันส่งคะแนน */}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/95 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ปิดหน้าต่าง</button>
          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={saving} onClick={() => handleSave(false)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                <span>บันทึกฉบับร่าง</span>
              </button>
              <button type="button" disabled={saving} onClick={() => handleSave(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50">
                <Send className="h-4 w-4" />
                <span>ยืนยันส่งผลคะแนน ({totalScore}/100)</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
