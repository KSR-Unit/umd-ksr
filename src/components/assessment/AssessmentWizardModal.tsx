'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Save, Send, Loader2, Lock, CheckCircle2 } from 'lucide-react';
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
import { AwardUploadProgressModal, type AwardUploadTaskItem } from './AwardUploadProgressModal';
import { trashAwardDriveItem, uploadHybridFileWithProgress } from '@/utils/hybridStorage';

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

function formatShortDimensionLabel(title: string): string {
  return title.replace(/^มิติที่\s*\d+\s*/, '').replace(/\s*\([^)]*คะแนน\)\s*$/, '').trim() || title;
}

function groupSectionTopics(section?: AwardCriteriaSection) {
  if (!section) return [];
  const map = new Map<string, typeof section.items>();
  section.items.forEach((item) => {
    const grp = item.id.split('_')[0] || '1';
    if (!map.has(grp)) map.set(grp, []);
    map.get(grp)!.push(item);
  });
  return Array.from(map.entries()).map(([grp, items]) => ({
    grp,
    maxPts: items.reduce((s, x) => s + x.maxScore, 0),
    items,
  }));
}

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
  const [pendingFiles, setPendingFiles] = useState<Record<string, File>>({});
  const [pendingRemovals, setPendingRemovals] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [progressModeLabel, setProgressModeLabel] = useState('บันทึกฉบับร่าง');
  const [uploadTasks, setUploadTasks] = useState<AwardUploadTaskItem[]>([]);
  const [dbSaveState, setDbSaveState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const { toast, confirm } = useFeedback();

  const prevOpenRef = React.useRef(false);
  const topAnchorRef = React.useRef<HTMLDivElement>(null);
  const scrollToTop = () => {
    requestAnimationFrame(() => topAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  React.useEffect(() => {
    if (open && !prevOpenRef.current) {
      setStepIdx(0);
      setTopicIdx(0);
      setAnswers(initialCriteria || {});
      setDeclaration(initialDeclaration || EMPTY_DECL);
      setPendingFiles({});
      setPendingRemovals({});
      setDirty(false);
      setProgressOpen(false);
      setUploadTasks([]);
      setDbSaveState('idle');
    }
    prevOpenRef.current = open;
  }, [open, initialCriteria, initialDeclaration]);

  const totalSteps = criteriaSections.length + 1;
  const isConsentStep = stepIdx === criteriaSections.length;
  const currentSection = criteriaSections[stepIdx];
  const allIds = React.useMemo(() => flattenCriteriaIds(criteriaSections), [criteriaSections]);
  const maxTotalScore = React.useMemo(
    () => criteriaSections.reduce((s, sec) => s + sec.items.reduce((a, i) => a + i.maxScore, 0), 0),
    [criteriaSections]
  );

  const topicGroups = React.useMemo(() => groupSectionTopics(currentSection), [currentSection]);

  const isFirstPage = stepIdx === 0 && topicIdx === 0;
  const isLastPage = isConsentStep;

  const handleGoPrev = () => {
    if (!isConsentStep && topicIdx > 0) {
      setTopicIdx((t) => t - 1);
      scrollToTop();
      return;
    }
    if (stepIdx > 0) {
      const prevStep = stepIdx - 1;
      const prevGroups = groupSectionTopics(criteriaSections[prevStep]);
      setStepIdx(prevStep);
      setTopicIdx(Math.max(0, prevGroups.length - 1));
      scrollToTop();
    }
  };

  const handleGoNext = () => {
    if (!isConsentStep && topicIdx < topicGroups.length - 1) {
      setTopicIdx((t) => t + 1);
      scrollToTop();
      return;
    }
    if (stepIdx < totalSteps - 1) {
      setStepIdx((i) => i + 1);
      setTopicIdx(0);
      scrollToTop();
    }
  };

  const nextButtonLabel = !isConsentStep && topicIdx < topicGroups.length - 1
    ? `หัวข้อถัดไป (หัวข้อที่ ${topicGroups[topicIdx + 1].grp})`
    : stepIdx + 1 < criteriaSections.length
      ? `มิติถัดไป (มิติที่ ${criteriaSections[stepIdx + 1].step})`
      : 'ขั้นสุดท้าย: คำรับรอง';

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
  const checkedConsentCount = consentItems.filter((c) => Boolean(declaration.consents[c.id])).length;
  const allConsentsChecked = consentItems.length > 0 && checkedConsentCount === consentItems.length;
  const allScoresCompleted = allIds.length > 0 && completedCount === allIds.length;
  const presidentFilled = declaration.certified_by_name.trim().length > 0;
  const prevYearValid = !declaration.previously_awarded || declaration.previous_award_year.trim().length > 0;
  const canFinalSubmit = allScoresCompleted && allConsentsChecked && presidentFilled && prevYearValid;
  const submitBlockerReason = !allScoresCompleted
    ? `กรุณาเลือกคะแนนประเมินตนเองให้ครบทุกข้อก่อนส่ง (กรอกแล้ว ${completedCount}/${allIds.length} ข้อ)`
    : !presidentFilled
      ? 'กรุณาระบุชื่อ-สกุล ประธานคณะทำงานผู้ลงนามรับรอง (ข้อ 2.1)'
      : !prevYearValid
        ? 'กรุณาระบุปี พ.ศ. ที่เคยได้รับรางวัล (ข้อ 2.5)'
        : !allConsentsChecked
          ? `กรุณาติ๊กยอมรับคำรับรองให้ครบทุกข้อ (${checkedConsentCount}/${consentItems.length} ข้อ)`
          : '';

  const pendingUploadCount = Object.keys(pendingFiles).length;
  const pendingRemoveCount = Object.keys(pendingRemovals).filter((id) => pendingRemovals[id] && !pendingFiles[id]).length;

  const updateItem = (id: string, patch: Partial<CriterionAnswer>) => {
    setDirty(true);
    setAnswers((prev) => ({
      ...prev,
      [id]: { score: prev[id]?.score ?? null, desc: prev[id]?.desc ?? '', file_url: prev[id]?.file_url ?? '', ...patch },
    }));
  };

  const setPendingFileFor = (id: string, file: File | null) => {
    setDirty(true);
    setPendingFiles((prev) => {
      const next = { ...prev };
      if (file) next[id] = file;
      else delete next[id];
      return next;
    });
    if (file) {
      setPendingRemovals((prev) => { const n = { ...prev }; delete n[id]; return n; });
    }
  };

  const setPendingRemoveFor = (id: string, remove: boolean) => {
    setDirty(true);
    setPendingRemovals((prev) => {
      const next = { ...prev };
      if (remove) next[id] = true;
      else delete next[id];
      return next;
    });
  };

  const handleRequestClose = async () => {
    if (saving || progressOpen) return;
    if (!readOnly && (dirty || pendingUploadCount > 0 || pendingRemoveCount > 0)) {
      const ok = await confirm({
        title: 'ยังไม่ได้บันทึกการแก้ไข',
        message:
          pendingUploadCount > 0
            ? `มีไฟล์ที่เลือกไว้ ${pendingUploadCount} รายการซึ่งยังไม่ได้อัปโหลด หากปิดตอนนี้ระบบจะยกเลิกการเปลี่ยนแปลงทั้งหมด (ไฟล์เดิมบน Google Drive จะไม่ถูกแก้ไข) ต้องการปิดใช่หรือไม่?`
            : 'มีการแก้ไขข้อมูลที่ยังไม่ได้บันทึก หากปิดหน้าต่างตอนนี้การแก้ไขจะถูกยกเลิก ต้องการปิดใช่หรือไม่?',
        confirmLabel: 'ปิดโดยไม่บันทึก',
        destructive: true,
      });
      if (!ok) return;
    }
    onClose();
  };

  const executeCommit = async (submitFinal: boolean) => {
    const uploadEntries = Object.entries(pendingFiles);
    const deleteIds = Object.keys(pendingRemovals).filter(
      (id) => pendingRemovals[id] && !pendingFiles[id] && Boolean(answers[id]?.file_url)
    );
    const initialTasks: AwardUploadTaskItem[] = [
      ...uploadEntries.map(([id, file]) => ({
        id,
        itemLabel: id.replace(/_/g, '.'),
        fileName: file.name,
        kind: 'upload' as const,
        progress: 0,
        status: 'queued' as const,
      })),
      ...deleteIds.map((id) => ({
        id: `del_${id}`,
        itemLabel: id.replace(/_/g, '.'),
        fileName: '',
        kind: 'delete' as const,
        progress: 0,
        status: 'queued' as const,
      })),
    ];

    setSaving(true);
    const workingAnswers: Record<string, CriterionAnswer> = { ...answers };

    if (initialTasks.length > 0) {
      setProgressModeLabel(submitFinal ? 'ส่งแบบประเมิน' : 'บันทึกฉบับร่าง');
      setUploadTasks(initialTasks);
      setDbSaveState('idle');
      setProgressOpen(true);
    }

    const patchTask = (taskId: string, patch: Partial<AwardUploadTaskItem>) => {
      setUploadTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
    };

    try {
      for (const [id, file] of uploadEntries) {
        patchTask(id, { status: 'running', progress: 3 });
        try {
          const folderPrefix = `award_${targetYear}_${id}`;
          const { publicUrl } = await uploadHybridFileWithProgress(file, folderPrefix, userId, (pct) => {
            patchTask(id, { progress: pct });
          });
          workingAnswers[id] = {
            score: workingAnswers[id]?.score ?? null,
            desc: workingAnswers[id]?.desc ?? '',
            file_url: publicUrl,
          };
          setAnswers((prev) => ({ ...prev, [id]: workingAnswers[id] }));
          setPendingFiles((prev) => { const n = { ...prev }; delete n[id]; return n; });
          setPendingRemovals((prev) => { const n = { ...prev }; delete n[id]; return n; });
          patchTask(id, { status: 'done', progress: 100 });
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'อัปโหลดไฟล์ไม่สำเร็จ';
          patchTask(id, { status: 'error', errorMsg: msg });
          toast(`อัปโหลดข้อ ${id.replace(/_/g, '.')} ไม่สำเร็จ: ${msg}`, 'error');
          return;
        }
      }

      for (const id of deleteIds) {
        const taskId = `del_${id}`;
        patchTask(taskId, { status: 'running', progress: 40 });
        const folderPrefix = `award_${targetYear}_${id}`;
        await trashAwardDriveItem(folderPrefix);
        workingAnswers[id] = {
          score: workingAnswers[id]?.score ?? null,
          desc: workingAnswers[id]?.desc ?? '',
          file_url: '',
        };
        setAnswers((prev) => ({ ...prev, [id]: workingAnswers[id] }));
        setPendingRemovals((prev) => { const n = { ...prev }; delete n[id]; return n; });
        patchTask(taskId, { status: 'done', progress: 100 });
      }

      setDbSaveState('saving');
      await onSaveAssessment(workingAnswers, totalScore, declaration, submitFinal);
      setDbSaveState('done');
      setDirty(false);

      if (initialTasks.length > 0) {
        await new Promise((r) => setTimeout(r, 450));
      }
      setProgressOpen(false);
      onClose();
    } catch {
      setDbSaveState('error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraft = async () => {
    await executeCommit(false);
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
    if (declaration.previously_awarded && !declaration.previous_award_year.trim()) {
      toast('กรุณาระบุปี พ.ศ. ที่เคยได้รับรางวัล (ข้อ 2.5)', 'error');
      return;
    }
    const missingConsent = consentItems.find((c) => !declaration.consents[c.id]);
    if (missingConsent) {
      toast(`กรุณากดยอมรับคำรับรองให้ครบทุกข้อ (ยังขาดข้อ ${missingConsent.clause})`, 'error');
      return;
    }
    const ok = await confirm({
      title: 'ยืนยันการส่งแบบประเมินองค์กรต้นแบบ',
      message: `คะแนนประเมินตนเองรวม ${totalScore}/${maxTotalScore} คะแนน รับรองโดย ${declaration.certified_by_name.trim()}${pendingUploadCount > 0 ? ` (พร้อมอัปโหลดหลักฐาน ${pendingUploadCount} ไฟล์)` : ''} เมื่อกดส่งแล้วจะไม่สามารถแก้ไขได้จนกว่าเจ้าหน้าที่ส่งกลับ`,
      confirmLabel: 'ยืนยันส่งใบสมัคร',
    });
    if (!ok) return;

    await executeCommit(true);
  };

  const footerBar = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-2">
        <button type="button" disabled={isFirstPage} onClick={handleGoPrev} className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" /><span>ก่อนหน้า</span>
        </button>
        {!isLastPage && (
          <button type="button" onClick={handleGoNext} className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800">
            <span>{nextButtonLabel}</span><ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          {pendingUploadCount > 0 && (
            <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800">
              รออัปโหลด {pendingUploadCount} ไฟล์
            </span>
          )}
          <button type="button" disabled={saving} onClick={handleSaveDraft} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}<span>บันทึกฉบับร่าง</span>
          </button>
          {isConsentStep && (
            <button
              type="button"
              disabled={saving || !canFinalSubmit}
              title={!canFinalSubmit ? submitBlockerReason : undefined}
              onClick={handleFinalSubmit}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" /><span>ส่งแบบประเมิน</span>
            </button>
          )}
        </div>
      )}
      {isConsentStep && !readOnly && !canFinalSubmit && submitBlockerReason && (
        <p className="w-full text-right text-[11px] font-semibold text-amber-800">{submitBlockerReason}</p>
      )}
    </div>
  );

  return (
    <ModalDialog
      open={open}
      onClose={handleRequestClose}
      title={`แบบประเมินตนเององค์กรต้นแบบ ประจำปี ${targetYear}`}
      maxWidthClass="max-w-4xl"
      footer={footerBar}
      headerActions={
        <div className="hidden items-center gap-2 text-xs font-bold sm:flex">
          <span className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-slate-700">กรอกแล้ว {completedCount} / {allIds.length} ข้อ</span>
          <span className={`rounded-xl border px-3 py-1.5 ${totalScore >= stage1PassScore ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-blue-200 bg-blue-50 text-blue-800'}`}>
            รวม {Number.isInteger(totalScore) ? totalScore : totalScore.toFixed(2)} / {maxTotalScore} คะแนน
          </span>
        </div>
      }
    >
      <div ref={topAnchorRef} className="space-y-4">
        {/* แถบเลือกมิติแบบการ์ดห่อบรรทัดอัตโนมัติ (ไม่ล้นขอบทั้งมือถือและคอมพิวเตอร์) */}
        <nav aria-label="ขั้นตอนการประเมิน">
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {criteriaSections.map((sec, idx) => {
              const secDone = sec.items.filter((it) => { const v = answers[it.id]?.score; return v !== null && v !== undefined && String(v) !== ''; }).length;
              const secMax = sec.items.reduce((s, it) => s + it.maxScore, 0);
              const active = idx === stepIdx;
              const allDone = secDone === sec.items.length && sec.items.length > 0;
              return (
                <li key={sec.step}>
                  <button
                    type="button"
                    aria-current={active ? 'step' : undefined}
                    onClick={() => { setStepIdx(idx); setTopicIdx(0); }}
                    className={`flex h-full w-full flex-col justify-between gap-1 rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                        : allDone
                          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:border-emerald-300'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                      <span>มิติที่ {sec.step}</span>
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : allDone ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-slate-600'}`}>
                        {secDone}/{sec.items.length} ข้อ • {secMax} คะแนน
                      </span>
                    </div>
                    <span className="text-xs font-bold leading-snug">{formatShortDimensionLabel(sec.title)}</span>
                  </button>
                </li>
              );
            })}
            <li>
              <button
                type="button"
                aria-current={isConsentStep ? 'step' : undefined}
                onClick={() => setStepIdx(criteriaSections.length)}
                className={`flex h-full w-full flex-col justify-between gap-1 rounded-xl border p-2.5 text-left transition ${
                  isConsentStep
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                    : allConsentsChecked
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950 hover:border-emerald-300'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                  <span>ขั้นสุดท้าย</span>
                  <span className={`rounded-md px-1.5 py-0.5 text-[10px] ${isConsentStep ? 'bg-white/20 text-white' : allConsentsChecked ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-slate-600'}`}>
                    {checkedConsentCount}/{consentItems.length} ข้อ
                  </span>
                </div>
                <span className="text-xs font-bold leading-snug">คำรับรองและส่งใบสมัคร</span>
              </button>
            </li>
          </ol>
        </nav>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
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
              onChange={(patch) => { setDirty(true); setDeclaration((prev) => ({ ...prev, ...patch })); }}
            />
          ) : (
            <div className="space-y-4">
              {/* การ์ดเลือกหัวข้อย่อยแบบห่อบรรทัดสมบูรณ์ อ่านครบไม่ล้นแท็บ */}
              <div className={`grid grid-cols-1 gap-2 ${topicGroups.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                {topicGroups.map((tg, tIdx) => {
                  const doneInTopic = tg.items.filter((it) => { const v = answers[it.id]?.score; return v !== null && v !== undefined && String(v) !== ''; }).length;
                  const topicLabel = AWARD_TOPIC_TITLES[tg.grp] || `หัวข้อ ${tg.grp}`;
                  const active = tIdx === topicIdx;
                  const topicComplete = doneInTopic === tg.items.length && tg.items.length > 0;
                  return (
                    <button
                      key={tg.grp}
                      type="button"
                      onClick={() => setTopicIdx(tIdx)}
                      className={`flex flex-col justify-between gap-1.5 rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-800'}`}>
                          {topicComplete && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                          <span>หัวข้อที่ {tg.grp} • {tg.maxPts} คะแนน</span>
                        </span>
                        <span className={`text-[11px] font-bold ${active ? 'text-indigo-100' : topicComplete ? 'text-emerald-700' : 'text-slate-500'}`}>
                          ทำแล้ว {doneInTopic}/{tg.items.length} ข้อ
                        </span>
                      </div>
                      <span className="text-xs font-semibold leading-relaxed">{topicLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4">
                {(activeTopic?.items || []).map((item) => (
                  <AssessmentCriterionCard
                    key={item.id}
                    item={item}
                    ans={answers[item.id] || { score: null, desc: '', file_url: '' }}
                    readOnly={readOnly}
                    userId={userId}
                    targetYear={targetYear}
                    pendingFile={pendingFiles[item.id] || null}
                    pendingRemoved={Boolean(pendingRemovals[item.id])}
                    onPendingFileChange={(f) => setPendingFileFor(item.id, f)}
                    onMarkRemoveExisting={(rm) => setPendingRemoveFor(item.id, rm)}
                    onUpdate={(patch) => updateItem(item.id, patch)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <AwardUploadProgressModal
        open={progressOpen}
        modeLabel={progressModeLabel}
        tasks={uploadTasks}
        dbState={dbSaveState}
        onCloseError={() => setProgressOpen(false)}
      />
    </ModalDialog>
  );
}
