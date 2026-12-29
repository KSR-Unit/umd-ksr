'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Save, Send, Loader2, Lock } from 'lucide-react';
import {
  AWARD_CRITERIA_SECTIONS,
  AWARD_TOPIC_TITLES,
  DEFAULT_AWARD_CONSENTS_2570,
  flattenCriteriaIds,
  type AwardConsentItem,
  type AwardCriteriaSection,
  type AwardDeclarationData,
} from '@/config/awardCriteria';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useFeedback } from '@/components/ui/ToastProvider';
import { AssessmentCriterionCard, type CriterionAnswer } from './AssessmentSubViews';
import { AwardConsentStep } from './AwardConsentStep';

export type { CriterionAnswer };

interface AssessmentWizardModalProps {
  open: boolean;
  onClose: () => void;
  targetYear: string;
  userId: string;
  readOnly: boolean;
  criteriaSections?: AwardCriteriaSection[];
  consentItems?: AwardConsentItem[];
  stage1PassScore?: number;
  initialCriteria: Record<string, CriterionAnswer>;
  initialDeclaration?: AwardDeclarationData;
  onSaveAssessment: (
    criteria: Record<string, CriterionAnswer>,
    totalScore: number,
    declaration: AwardDeclarationData,
    submitFinal: boolean
  ) => Promise<void>;
}

const EMPTY_DECL: AwardDeclarationData = {
  consents: {},
  previously_awarded: false,
  previous_award_year: '',
  continuation_note: '',
  certified_by_name: '',
};

export function AssessmentWizardModal({
  open,
  onClose,
  targetYear,
  userId,
  readOnly,
  criteriaSections = AWARD_CRITERIA_SECTIONS,
  consentItems = DEFAULT_AWARD_CONSENTS_2570,
  stage1PassScore = 65,
  initialCriteria,
  initialDeclaration,
  onSaveAssessment,
}: AssessmentWizardModalProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [topicIdx, setTopicIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, CriterionAnswer>>(initialCriteria);
  const [declaration, setDeclaration] = useState<AwardDeclarationData>(initialDeclaration || EMPTY_DECL);
  const [saving, setSaving] = useState(false);
  const { toast, confirm } = useFeedback();

  const prevOpenRef = React.useRef(false);
  React.useEffect(() => {
    if (open && !prevOpenRef.current) {
      setStepIdx(0);
      setTopicIdx(0);
      setAnswers(initialCriteria || {});
      setDeclaration(initialDeclaration || EMPTY_DECL);
    }
    prevOpenRef.current = open;
  }, [open, initialCriteria, initialDeclaration]);

  const totalSteps = criteriaSections.length + 1; // +1 step สำหรับคำรับรองและส่งใบสมัคร
  const isConsentStep = stepIdx === criteriaSections.length;
  const currentSection = criteriaSections[stepIdx];
  const allIds = React.useMemo(() => flattenCriteriaIds(criteriaSections), [criteriaSections]);
  const maxTotalScore = React.useMemo(
    () => criteriaSections.reduce((s, sec) => s + sec.items.reduce((a, i) => a + i.maxScore, 0), 0),
    [criteriaSections]
  );

  const topicGroups = React.useMemo(() => {
    if (!currentSection) return [];
    const map = new Map<string, typeof currentSection.items>();
    currentSection.items.forEach((item) => {
      const grp = item.id.split('_')[0] || '1';
      if (!map.has(grp)) map.set(grp, []);
      map.get(grp)!.push(item);
    });
    return Array.from(map.entries()).map(([grp, items]) => ({
      grp,
      maxPts: items.reduce((s, x) => s + x.maxScore, 0),
      items,
    }));
  }, [currentSection]);

  const activeTopic = topicGroups[topicIdx] || topicGroups[0];
  const totalScore = Number(
    allIds
      .reduce((sum, id) => {
        const val = answers[id]?.score;
        return sum + (typeof val === 'number' && !Number.isNaN(val) ? val : 0);
      }, 0)
      .toFixed(2)
  );
  const completedCount = allIds.filter((id) => {
    const val = answers[id]?.score;
    return val !== null && val !== undefined && String(val) !== '';
  }).length;

  const updateItem = (id: string, patch: Partial<CriterionAnswer>) => {
    setAnswers((prev) => ({
      ...prev,
      [id]: { score: prev[id]?.score ?? null, desc: prev[id]?.desc ?? '', file_url: prev[id]?.file_url ?? '', ...patch },
    }));
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      await onSaveAssessment(answers, totalScore, declaration, false);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleFinalSubmit = async () => {
    if (completedCount < allIds.length) {
      toast(`กรุณาให้คะแนนครบทั้ง ${allIds.length} ข้อ (ปัจจุบันกรอกแล้ว ${completedCount}/${allIds.length} ข้อ)`, 'error');
      return;
    }
    if (!declaration.certified_by_name.trim()) {
      toast('กรุณาระบุชื่อ-สกุล ประธานคณะทำงานบริหารประจำศูนย์ฯ ผู้รับรองข้อมูล (ข้อ 2.1)', 'error');
      return;
    }
    if (declaration.previously_awarded && (!declaration.previous_award_year.trim() || !declaration.continuation_note.trim())) {
      toast('กรุณาระบุปี พ.ศ. ที่เคยได้รับรางวัลและสรุปผลงานพัฒนาต่อยอดใหม่ (ข้อ 2.5)', 'error');
      return;
    }
    const missingConsent = consentItems.find((c) => c.required && !declaration.consents[c.id]);
    if (missingConsent) {
      toast(`กรุณากดยอมรับคำรับรองข้อ ${missingConsent.clause} ก่อนยืนยันส่งใบสมัคร`, 'error');
      return;
    }
    const ok = await confirm({
      title: 'ยืนยันการส่งแบบประเมินองค์กรต้นแบบ',
      message: `คะแนนประเมินตนเองรวม ${totalScore}/${maxTotalScore} คะแนน รับรองโดย ${declaration.certified_by_name.trim()} เมื่อกดส่งแล้วจะไม่สามารถแก้ไขได้จนกว่าเจ้าหน้าที่ส่งกลับ`,
      confirmLabel: 'ยืนยันส่งใบสมัคร',
    });
    if (!ok) return;

    setSaving(true);
    try {
      await onSaveAssessment(answers, totalScore, declaration, true);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`แบบประเมินตนเององค์กรต้นแบบ ประจำปี ${targetYear}`}
      maxWidthClass="max-w-4xl"
      headerActions={
        <div className="hidden items-center gap-2 text-xs font-bold sm:flex">
          <span className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-slate-700">กรอกแล้ว {completedCount} / {allIds.length} ข้อ</span>
          <span className={`rounded-xl border px-3 py-1.5 ${totalScore >= stage1PassScore ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
            รวม {Number.isInteger(totalScore) ? totalScore : totalScore.toFixed(2)} / {maxTotalScore} คะแนน
          </span>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <nav aria-label="ขั้นตอนการประเมิน" className="min-w-0 flex-1">
            <ol className="flex items-end gap-1 overflow-x-auto">
              {criteriaSections.map((sec, idx) => (
                <li key={sec.step} className="shrink-0">
                  <button
                    type="button"
                    aria-current={idx === stepIdx ? 'step' : undefined}
                    onClick={() => { setStepIdx(idx); setTopicIdx(0); }}
                    className={`whitespace-nowrap rounded-t-xl border px-3.5 py-2 text-xs font-bold transition ${idx === stepIdx ? 'relative z-10 -mb-px border-slate-300 border-t-2 border-t-blue-600 border-b-white bg-white text-blue-700' : 'border-slate-300 bg-slate-200/80 text-slate-700 hover:bg-slate-200'}`}
                  >
                    {sec.title}
                  </button>
                </li>
              ))}
              <li className="shrink-0">
                <button
                  type="button"
                  aria-current={isConsentStep ? 'step' : undefined}
                  onClick={() => setStepIdx(criteriaSections.length)}
                  className={`whitespace-nowrap rounded-t-xl border px-3.5 py-2 text-xs font-bold transition ${isConsentStep ? 'relative z-10 -mb-px border-slate-300 border-t-2 border-t-emerald-600 border-b-white bg-white text-emerald-700' : 'border-slate-300 bg-slate-200/80 text-slate-700 hover:bg-slate-200'}`}
                >
                  คำรับรองและส่งใบสมัคร
                </button>
              </li>
            </ol>
          </nav>

          <div className="rounded-b-2xl rounded-tr-2xl border border-slate-300 bg-white p-3.5 shadow-xs">
            {readOnly && (
              <div className="mb-3 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-blue-900">
                <Lock className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                <span>โหมดแสดงข้อมูลเพื่อตรวจสอบ (ไม่สามารถแก้ไขได้)</span>
              </div>
            )}

            {isConsentStep ? (
              <AwardConsentStep
                totalScore={totalScore}
                maxTotalScore={maxTotalScore}
                stage1PassScore={stage1PassScore}
                completedCount={completedCount}
                totalItemsCount={allIds.length}
                consentItems={consentItems}
                declaration={declaration}
                readOnly={readOnly}
                onChange={(patch) => setDeclaration((prev) => ({ ...prev, ...patch }))}
              />
            ) : (
              <>
                <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-2.5">
                  {topicGroups.map((tg, tIdx) => {
                    const doneInTopic = tg.items.filter((it) => { const v = answers[it.id]?.score; return v !== null && v !== undefined && String(v) !== ''; }).length;
                    const topicLabel = AWARD_TOPIC_TITLES[tg.grp] || `หัวข้อ ${tg.grp}`;
                    return (
                      <button
                        key={tg.grp}
                        type="button"
                        onClick={() => setTopicIdx(tIdx)}
                        className={`whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-bold transition ${tIdx === topicIdx ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs' : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                      >
                        {topicLabel} ({tg.maxPts} คะแนน) • {doneInTopic}/{tg.items.length}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-4 space-y-4">
                  {(activeTopic?.items || []).map((item) => (
                    <AssessmentCriterionCard
                      key={item.id}
                      item={item}
                      ans={answers[item.id] || { score: null, desc: '', file_url: '' }}
                      readOnly={readOnly}
                      userId={userId}
                      targetYear={targetYear}
                      onUpdate={(patch) => updateItem(item.id, patch)}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/95 pb-1 pt-3 backdrop-blur-xs">
          <div className="flex gap-2">
            <button type="button" disabled={stepIdx === 0} onClick={() => { setStepIdx((i) => Math.max(0, i - 1)); setTopicIdx(0); }} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /><span>ส่วนก่อนหน้า</span>
            </button>
            {stepIdx < totalSteps - 1 && (
              <button type="button" onClick={() => { setStepIdx((i) => Math.min(totalSteps - 1, i + 1)); setTopicIdx(0); }} className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">
                <span>ส่วนถัดไป</span><ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={saving} onClick={handleSaveDraft} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}<span>บันทึกฉบับร่าง</span>
              </button>
              {isConsentStep && (
                <button type="button" disabled={saving} onClick={handleFinalSubmit} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700">
                  <Send className="h-4 w-4" aria-hidden="true" /><span>ส่งแบบประเมิน</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
