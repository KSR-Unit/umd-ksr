'use client';

import React from 'react';
import { Award, Lock, CalendarX, ExternalLink, FileSignature, Printer, Info } from 'lucide-react';
import {
  getAllowedScoreOptions,
  type AwardCriteriaSection,
  type AwardCriterionItem,
  type AwardEligibilityConfig,
} from '@/config/awardCriteria';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { formatThaiDate } from '@/utils/formatters';
import { resolveRegisteredCutoffDate } from '@/lib/centerEligibility';
import { AssessmentPrintModal } from './AssessmentPrintModal';

export interface CriterionAnswer {
  score: number | null;
  desc: string;
  file_url: string;
}

export function AssessmentCriterionCard({
  item,
  ans,
  readOnly,
  userId,
  targetYear,
  pendingFile = null,
  pendingRemoved = false,
  onPendingFileChange,
  onMarkRemoveExisting,
  onUpdate,
}: {
  item: AwardCriterionItem;
  ans: CriterionAnswer;
  readOnly: boolean;
  userId: string;
  targetYear?: string;
  pendingFile?: File | null;
  pendingRemoved?: boolean;
  onPendingFileChange?: (file: File | null) => void;
  onMarkRemoveExisting?: (remove: boolean) => void;
  onUpdate: (patch: Partial<CriterionAnswer>) => void;
}) {
  const scoreOptions = getAllowedScoreOptions(item);
  const [fileMode, setFileMode] = React.useState<'upload' | 'cloud'>('upload');
  const folderPrefix = targetYear ? `award_${targetYear}_${item.id}` : `award_${item.id}`;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5">
        <h2 className="text-sm font-bold leading-relaxed text-slate-900">{item.title}</h2>
        <span className="shrink-0 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
          เต็ม {item.maxScore}
        </span>
      </div>

      {item.rubric && item.rubric.length > 0 && (
        <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2.5 text-xs leading-relaxed text-slate-700">
          <div className="mb-1 flex items-center gap-1.5 font-bold text-blue-900">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>เกณฑ์การให้คะแนนย่อย</span>
          </div>
          <ul className="list-disc space-y-0.5 pl-4">
            {item.rubric.map((line, idx) => (
              <li key={idx}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="space-y-1 md:col-span-4">
          <label htmlFor={`sc-${item.id}`} className="block text-xs font-bold text-slate-700">
            คะแนนประเมินตนเอง <span className="text-red-600">*</span>
          </label>
          <select
            id={`sc-${item.id}`}
            disabled={readOnly}
            value={ans.score === null || ans.score === undefined ? '' : String(ans.score)}
            onChange={(e) => onUpdate({ score: e.target.value === '' ? null : Number(e.target.value) })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-blue-700 disabled:bg-slate-100"
          >
            <option value="">-- เลือกคะแนน --</option>
            {scoreOptions.map((n) => (
              <option key={n} value={String(n)}>
                {Number.isInteger(n) ? n : n.toFixed(1)} คะแนน
              </option>
            ))}
          </select>
          {!readOnly && (
            <div className="space-y-1.5 pt-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFileMode('upload')}
                  className={`min-h-10 rounded-xl border px-2 py-2 text-xs font-bold transition ${
                    fileMode === 'upload' ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  อัปโหลดรูป / PDF
                </button>
                <button
                  type="button"
                  onClick={() => setFileMode('cloud')}
                  className={`min-h-10 rounded-xl border px-2 py-2 text-xs font-bold transition ${
                    fileMode === 'cloud' ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  วางลิงก์คลาวด์
                </button>
              </div>
              <HybridFileField
                label={`หลักฐานข้อ ${item.id.replace('_', '.')}`}
                value={ans.file_url || ''}
                onChange={(url) => {
                  onPendingFileChange?.(null);
                  onMarkRemoveExisting?.(false);
                  onUpdate({ file_url: url });
                }}
                folderPrefix={folderPrefix}
                userId={userId}
                disabled={readOnly}
                externalMode={fileMode}
                hideModeToggle
                compact
                deferred={Boolean(onPendingFileChange)}
                pendingFile={pendingFile}
                pendingRemoved={pendingRemoved}
                onPendingFileChange={onPendingFileChange}
                onMarkRemoveExisting={onMarkRemoveExisting}
              />
            </div>
          )}
        </div>

        <div className="space-y-1 md:col-span-8">
          <label htmlFor={`ds-${item.id}`} className="block text-xs font-bold text-slate-700">
            สรุปผลการดำเนินงานของศูนย์
          </label>
          <textarea
            id={`ds-${item.id}`}
            rows={4}
            disabled={readOnly}
            value={ans.desc || ''}
            onChange={(e) => onUpdate({ desc: e.target.value })}
            placeholder="อธิบายวิธีปฏิบัติหรือผลลัพธ์โดยย่อให้สอดคล้องกับเกณฑ์คะแนนย่อย..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 disabled:bg-slate-100"
          />
        </div>
      </div>

      {!readOnly && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
          {fileMode === 'upload'
            ? 'คำแนะนำ: ไฟล์รูปภาพหรือ PDF ต้องไม่เกิน 3 MB หากเกินกรุณาอัปโหลดลง Google Drive แล้วใช้โหมด "วางลิงก์คลาวด์" แทน'
            : 'ข้อควรระวัง: กรุณาตั้งค่าการแชร์ลิงก์เป็น “ทุกคนที่มีลิงก์สามารถดูได้” เพื่อให้คณะอนุกรรมการเปิดตรวจได้ หากดูไม่ได้ถือว่าหลักฐานไม่สมบูรณ์'}
        </p>
      )}
      {readOnly && ans.file_url && (
        <HybridFileField label={`หลักฐานประกอบข้อ ${item.id.replace('_', '.')}`} value={ans.file_url} onChange={() => {}} folderPrefix={folderPrefix} userId={userId} disabled compact />
      )}
    </div>
  );
}

export function AssessmentEligibilityView({
  isOpen,
  roundStatusCode,
  isEligible,
  establishedOk,
  checkedYear,
  eligibilityConfig,
  criteriaSections,
  settings,
  gradeRecord,
  myAssessment,
  returnDeadline = null,
  adminFeedback = null,
  isReturnOverdue = false,
  isPresident = true,
  defaultSenderName = '',
  defaultSenderAddress = '',
  defaultSenderPhone = '',
  onStartWizard,
}: {
  isOpen: boolean;
  roundStatusCode?: 'closed' | 'paused' | 'unscheduled' | 'upcoming' | 'open' | 'reviewing';
  isEligible: boolean;
  establishedOk: boolean;
  checkedYear: string;
  eligibilityConfig: AwardEligibilityConfig;
  criteriaSections: AwardCriteriaSection[];
  settings: { target_year: string; start_date: string; end_date: string; welcome_message: string; regulation_link: string };
  gradeRecord: { grade: string; score: number } | null;
  myAssessment: { status: string; total_score: number } | null;
  returnDeadline?: string | null;
  adminFeedback?: string | null;
  isReturnOverdue?: boolean;
  isPresident?: boolean;
  defaultSenderName?: string;
  defaultSenderAddress?: string;
  defaultSenderPhone?: string;
  onStartWizard: () => void;
}) {
  const [showPrintModal, setShowPrintModal] = React.useState(false);
  const cutoffDate = resolveRegisteredCutoffDate(
    settings.end_date,
    eligibilityConfig.min_registered_years,
    eligibilityConfig.registered_before_date
  );

  if (!isOpen && myAssessment?.status !== 'Submitted') {
    const isPaused = roundStatusCode === 'paused';
    const isClosed = roundStatusCode === 'closed';
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <CalendarX className="h-8 w-8" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">
          {isReturnOverdue
            ? 'พ้นกำหนดวันส่งแก้ไขแบบประเมินแล้ว'
            : isPaused
              ? 'อยู่ระหว่างพักรับสมัครชั่วคราว'
              : isClosed
                ? `ปิดรอบการประกวดปี ${settings.target_year} แล้ว`
                : 'อยู่นอกช่วงเวลาเปิดรับสมัคร'}
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          {isReturnOverdue && returnDeadline ? (
            <>
              กำหนดส่งแก้ไขรายศูนย์ของท่านสิ้นสุดเมื่อวันที่ <strong>{formatThaiDate(returnDeadline, true)}</strong>
              {adminFeedback ? ` (${adminFeedback})` : ''} กรุณาติดต่อเจ้าหน้าที่หากต้องการขอขยายกำหนดส่ง
            </>
          ) : isPaused ? (
            <>ผู้ดูแลระบบพักการเปิดรับสมัครรอบปี {settings.target_year} ชั่วคราว กรุณารอประกาศเปิดรับสมัครอีกครั้ง</>
          ) : (
            <>
              รอบการประกวดประจำปี {settings.target_year} เปิดรับตั้งแต่วันที่{' '}
              <strong>{formatThaiDate(settings.start_date, true)}</strong> ถึง{' '}
              <strong>{formatThaiDate(settings.end_date, true)}</strong>
            </>
          )}
        </p>
      </div>
    );
  }

  if (!isEligible && myAssessment?.status !== 'Submitted') {
    const gradeText = eligibilityConfig.min_grade === 'all' ? 'ตามเกณฑ์คะแนนขั้นต่ำ' : `ระดับ ${eligibilityConfig.min_grade} ขึ้นไป`;
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <Lock className="h-8 w-8" aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">ศูนย์ของท่านยังไม่ผ่านคุณสมบัติเข้าร่วมในปี {settings.target_year}</h2>
        <p className="mt-2 text-sm text-slate-600">
          ผลการประเมินมาตรฐานปี {checkedYear}:{' '}
          <strong>{gradeRecord ? `${gradeRecord.grade} (${gradeRecord.score} คะแนน)` : 'ยังไม่ได้รับอนุมัติสิทธิ์เข้าร่วมประกวด'}</strong>
        </p>
        {!establishedOk && (
          <p className="mt-1 text-xs font-semibold text-amber-800">
            • {cutoffDate
              ? `ศูนย์ต้องขึ้นทะเบียนไม่เกินวันที่ ${formatThaiDate(cutoffDate, true)} และเปิดดำเนินการอยู่`
              : `ระยะเวลาขึ้นทะเบียนยังไม่ครบ ${eligibilityConfig.min_registered_years} ปี นับถึงวันปิดรับสมัคร (${formatThaiDate(settings.end_date, true)})`}
          </p>
        )}
        <p className="mt-1 text-xs text-slate-500">
          คุณสมบัติ: {cutoffDate ? `ขึ้นทะเบียนไม่เกินวันที่ ${formatThaiDate(cutoffDate, true)}` : `ขึ้นทะเบียนไม่น้อยกว่า ${eligibilityConfig.min_registered_years} ปี`} และมีผลประเมินปี {checkedYear} {gradeText} ({eligibilityConfig.min_score} คะแนนขึ้นไป)
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-yellow-50 p-6 shadow-md sm:p-8">
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-md">
          <Award className="h-9 w-9" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-bold text-amber-950">ขอแสดงความยินดี! ศูนย์ของท่านผ่านคุณสมบัติเข้าร่วมประกวดปี {settings.target_year}</h2>
        <p className="mt-1 text-sm text-amber-900">
          ผลประเมินมาตรฐานปี {checkedYear}: <strong>{gradeRecord?.grade || 'ระดับดีเด่น A'}</strong>{' '}
          {gradeRecord?.score ? `(${gradeRecord.score} คะแนน)` : ''}
        </p>
      </div>

      {myAssessment?.status === 'Draft' && returnDeadline && (
        <div className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-left text-xs text-amber-950">
          <p className="text-sm font-extrabold text-amber-900">
            เจ้าหน้าที่ส่งแบบประเมินกลับให้แก้ไข — กรุณาส่งคืนภายในวันที่ {formatThaiDate(returnDeadline, true)}
          </p>
          {adminFeedback && (
            <p className="mt-1 whitespace-pre-line leading-relaxed">
              <strong>รายการที่ให้แก้ไข:</strong> {adminFeedback}
            </p>
          )}
        </div>
      )}

      {settings.welcome_message && (
        <div className="mt-5 whitespace-pre-line rounded-2xl border border-amber-200/70 bg-white/90 p-4 text-sm text-slate-700">
          {settings.welcome_message}
        </div>
      )}

      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
        {settings.regulation_link && (
          <a href={settings.regulation_link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-sm font-bold text-blue-700 hover:bg-blue-100 sm:w-auto">
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            <span>อ่านหลักเกณฑ์และดาวน์โหลดเอกสาร</span>
          </a>
        )}
        <button type="button" onClick={onStartWizard} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 sm:w-auto">
          <FileSignature className="h-4 w-4" aria-hidden="true" />
          <span>
            {!isPresident
              ? 'ดูแบบประเมินตนเอง (ดูอย่างเดียว)'
              : myAssessment?.status === 'Submitted'
                ? `ดูแบบประเมินที่ส่งแล้ว (${myAssessment.total_score}/100)`
                : myAssessment?.status === 'Draft'
                  ? `ยื่นออนไลน์: ทำแบบประเมินต่อ (${myAssessment.total_score}/100)`
                  : 'ยื่นออนไลน์ (ทำแบบประเมินตนเอง)'}
          </span>
        </button>
        {isPresident && (
          <button type="button" onClick={() => setShowPrintModal(true)} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-5 py-3 text-sm font-bold text-emerald-800 hover:bg-emerald-100 sm:w-auto">
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>ยื่นเป็นรูปเล่ม (พิมพ์ที่อยู่ & แบบประเมิน)</span>
          </button>
        )}
      </div>
      {showPrintModal && (
        <AssessmentPrintModal
          targetYear={settings.target_year}
          endDate={settings.end_date}
          criteriaSections={criteriaSections}
          defaultSenderName={defaultSenderName}
          defaultSenderAddress={defaultSenderAddress}
          defaultSenderPhone={defaultSenderPhone}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
}
