'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import { computeAutoRoundStatus } from '@/lib/awardRoundStatus';
import {
  resolveAwardConsents,
  resolveAwardCriteria,
  resolveAwardEligibility,
  type AwardConsentItem,
  type AwardCriteriaSection,
  type AwardDeclarationData,
  type AwardEligibilityConfig,
} from '@/config/awardCriteria';
import { AssessmentWizardModal, type CriterionAnswer } from './AssessmentWizardModal';
import { AwardRoundHeader } from './AwardRoundHeader';
import { AwardScheduleTab } from './AwardScheduleTab';
import { AwardCriteriaInlinePanel } from './AwardCriteriaInlinePanel';
import { AwardEligibleCentersTab } from './AwardEligibleCentersTab';
import { AwardSubmissionsTab } from './AwardSubmissionsTab';
import { AwardAssessorsTab } from './AwardAssessorsTab';
import { AwardResultsTab } from './AwardResultsTab';
import { AwardStaffScreeningModal } from './AwardStaffScreeningModal';
import { AwardStage1PrintModal } from './AwardStage1PrintModal';
import type { AwardRoundRecord } from './AwardRoundsPanel';

export interface AwardSettingsState {
  target_year: string;
  start_date: string;
  end_date: string;
  welcome_message: string;
  regulation_link: string;
  eligibility_config: AwardEligibilityConfig;
  criteria_config: AwardCriteriaSection[];
  consent_config: AwardConsentItem[];
}

type FlowStepTab = 'schedule' | 'criteria' | 'eligible' | 'submissions' | 'assessors' | 'results';

export function AssessmentAdminPanel({
  settings,
  onSettingsSaved,
}: {
  settings: AwardSettingsState;
  onSettingsSaved: () => void;
}) {
  const { toast, confirm } = useFeedback();
  const [rounds, setRounds] = useState<AwardRoundRecord[]>([]);
  const [selectedRoundId, setSelectedRoundId] = useState<string>('');
  const [stepTab, setStepTab] = useState<FlowStepTab>('schedule');
  const [loadingRounds, setLoadingRounds] = useState(true);
  const [savingRound, setSavingRound] = useState(false);

  const [submissions, setSubmissions] = useState<any[]>([]);
  const [approvedCount, setApprovedCount] = useState(0);
  const [inspectRow, setInspectRow] = useState<any | null>(null);
  const [screeningRow, setScreeningRow] = useState<any | null>(null);
  const [printRow, setPrintRow] = useState<any | null>(null);

  const callRoundsApi = useCallback(async (method: 'GET' | 'POST', body?: Record<string, any>) => {
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch('/api/award/rounds', {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
    return json;
  }, []);

  const loadRounds = useCallback(async () => {
    setLoadingRounds(true);
    try {
      const json = await callRoundsApi('GET');
      const list = (json.rounds || []) as AwardRoundRecord[];
      setRounds(list);
      setSelectedRoundId((prev) => {
        if (prev && list.some((r) => r.id === prev)) return prev;
        return (list.find((r) => r.is_active) || list[0])?.id || '';
      });
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'โหลดรอบประกวดไม่สำเร็จ', 'error');
    } finally {
      setLoadingRounds(false);
    }
  }, [callRoundsApi, toast]);

  useEffect(() => { loadRounds(); }, [loadRounds]);

  const selectedRound = rounds.find((r) => r.id === selectedRoundId) || rounds.find((r) => r.is_active) || rounds[0] || null;
  const activeYear = selectedRound?.year || settings.target_year || '2570';

  const loadRoundSubmissions = useCallback(async () => {
    const [{ data: subs, error: subErr }, { count: grCount }] = await Promise.all([
      supabase
        .from('mediation_self_assessments')
        .select('id, user_id, unit_code, year, status, total_score, submission_channel, postal_tracking_no, postal_attachment_url, criteria, consents, previously_awarded, previous_award_year, continuation_note, certified_by_name, return_deadline, returned_at, admin_feedback, staff_screening, staff_screened_score, staff_screening_status, staff_screening_summary, staff_screened_by_name, staff_screened_at, stage1_resolution, stage1_resolution_status, stage1_meeting_no, stage1_meeting_date, stage1_meeting_note, stage1_resolved_by_name, stage1_resolved_at, stage1_resolution_history, stage1_avg_score, stage1_passed, stage2_avg_score, final_award_tier, updated_at, app_user_profiles!mediation_self_assessments_user_id_fkey(name, province)')
        .eq('year', activeYear)
        .order('updated_at', { ascending: false }),
      supabase.from('mediation_center_grades').select('id', { count: 'exact', head: true }).eq('year', activeYear),
    ]);
    if (subErr) {
      toast(`โหลดรายชื่อศูนย์ที่สมัครไม่สำเร็จ: ${subErr.message}`, 'error');
    }
    setSubmissions(subs || []);
    setApprovedCount(grCount || 0);
  }, [activeYear, toast]);

  useEffect(() => {
    if (activeYear) loadRoundSubmissions();
  }, [activeYear, loadRoundSubmissions]);

  const updateSelectedRound = async (patch: Record<string, any>, successMsg: string) => {
    if (!selectedRound) return;
    setSavingRound(true);
    try {
      await callRoundsApi('POST', { action: 'update_round', id: selectedRound.id, ...patch });
      toast(successMsg);
      await loadRounds();
      if (selectedRound.is_active) onSettingsSaved();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ', 'error');
      throw e;
    } finally {
      setSavingRound(false);
    }
  };

  const handleCreateRound = async (newYear: string, cloneFromYear: string) => {
    setSavingRound(true);
    try {
      const json = await callRoundsApi('POST', { action: 'create_round', year: newYear, clone_from_year: cloneFromYear });
      toast(`สร้างรอบประกวดปี ${newYear} โดยคัดลอกเกณฑ์จากปี ${cloneFromYear} เรียบร้อยแล้ว`);
      setSelectedRoundId(json.round?.id || '');
      setStepTab('schedule');
      await loadRounds();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'สร้างรอบปีใหม่ไม่สำเร็จ', 'error');
    } finally {
      setSavingRound(false);
    }
  };

  const handleActivateRound = async (round: AwardRoundRecord) => {
    setSavingRound(true);
    try {
      await callRoundsApi('POST', { action: 'activate_round', id: round.id });
      toast(`ตั้งปี ${round.year} เป็นรอบหลักปัจจุบันเรียบร้อยแล้ว`);
      await loadRounds();
      onSettingsSaved();
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'สลับรอบไม่สำเร็จ', 'error');
    } finally {
      setSavingRound(false);
    }
  };

  const handleReturnForEdit = async (sub: any, payload: { returnDeadline: string; feedback: string }) => {
    const { data: sess } = await supabase.auth.getSession();
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('mediation_self_assessments')
      .update({
        status: 'Draft',
        return_deadline: payload.returnDeadline,
        admin_feedback: payload.feedback,
        returned_at: nowIso,
        returned_by: sess.session?.user?.id || null,
        updated_at: nowIso,
      })
      .eq('id', sub.id);
    if (error) { toast(error.message, 'error'); throw error; }
    toast(`ส่งกลับให้ [${sub.unit_code}] แก้ไขได้ถึงวันที่ ${payload.returnDeadline} เรียบร้อยแล้ว`);
    loadRoundSubmissions();
  };

  if (loadingRounds && !selectedRound) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">กำลังโหลดรอบประกวดองค์กรต้นแบบ...</div>;
  }

  const autoStatus = selectedRound
    ? computeAutoRoundStatus(selectedRound.status, selectedRound.start_date, selectedRound.end_date)
    : null;
  const locked = Boolean(autoStatus?.isLocked);
  const eligConfig = resolveAwardEligibility(selectedRound?.eligibility_config, activeYear);
  const stage1Criteria = resolveAwardCriteria(selectedRound?.stage1_criteria_config);
  const consentItems = resolveAwardConsents((selectedRound as any)?.consent_config);
  const totalCriteriaCount = stage1Criteria.reduce((s, sec) => s + sec.items.length, 0);
  const totalCriteriaMax = stage1Criteria.reduce((s, sec) => s + sec.items.reduce((a, b) => a + b.maxScore, 0), 0);
  const passScore = eligConfig.stage1_pass_score || 65;
  const roundEndDate = selectedRound?.end_date ? String(selectedRound.end_date).slice(0, 10) : '';

  const inspectDeclaration: AwardDeclarationData | undefined = inspectRow
    ? {
        consents: (inspectRow.consents as Record<string, boolean>) || {},
        previously_awarded: Boolean(inspectRow.previously_awarded),
        previous_award_year: String(inspectRow.previous_award_year || ''),
        continuation_note: String(inspectRow.continuation_note || ''),
        certified_by_name: String(inspectRow.certified_by_name || ''),
      }
    : undefined;

  const prepSteps: { id: FlowStepTab; label: string }[] = [
    { id: 'schedule', label: '1. วันรับสมัครและประกาศ' },
    { id: 'criteria', label: '2. เกณฑ์และตัวชี้วัด' },
    { id: 'eligible', label: `3. คุณสมบัติและคัดกรองสิทธิ์ (${approvedCount.toLocaleString('th-TH')})` },
  ];
  const opsSteps: { id: FlowStepTab; label: string }[] = [
    { id: 'submissions', label: `4. ศูนย์ที่สมัคร (${submissions.length.toLocaleString('th-TH')})` },
    { id: 'assessors', label: '5. คณะอนุกรรมการตรวจประเมิน' },
    { id: 'results', label: '6. สรุปผลและประกาศรางวัล' },
  ];

  return (
    <div className="space-y-4">
      {/* แถบหัวรอบปีด้านบนสุด + สถานะอัตโนมัติ */}
      <AwardRoundHeader
        rounds={rounds}
        selectedRound={selectedRound}
        saving={savingRound}
        onSelectRound={setSelectedRoundId}
        onCreateRound={handleCreateRound}
        onActivateRound={handleActivateRound}
        onTogglePause={(r) =>
          updateSelectedRound(
            { status: r.status === 'draft' ? 'open' : 'draft' },
            r.status === 'draft' ? `เปิดใช้สถานะอัตโนมัติตามวันที่สำหรับปี ${r.year} แล้ว` : `พักการรับสมัครชั่วคราวสำหรับปี ${r.year} แล้ว`
          )
        }
        onReopenClosed={(r) => updateSelectedRound({ status: 'open' }, `ปลดล็อกรอบปี ${r.year} เรียบร้อยแล้ว`)}
      />

      {/* แถบนำทาง 6 ขั้นตอนตามลำดับเวลาจริง (เตรียมรอบ | รับสมัครและตัดสิน) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
        <div role="tablist" aria-label="ขั้นตอนการจัดการประกวดองค์กรต้นแบบ" className="tablist-scroller flex flex-nowrap items-center gap-1 overflow-x-auto">
          <span className="shrink-0 px-2 text-[10px] font-extrabold uppercase tracking-wide text-slate-400">เตรียมรอบ</span>
          {prepSteps.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={stepTab === t.id}
              style={stepTab === t.id ? { color: '#ffffff' } : undefined}
              onClick={() => setStepTab(t.id)}
              className={`min-h-10 shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition after:hidden! ${
                stepTab === t.id ? 'bg-blue-600! text-white! shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
          <span className="mx-1 h-5 w-px shrink-0 bg-slate-200" aria-hidden="true" />
          <span className="shrink-0 px-2 text-[10px] font-extrabold uppercase tracking-wide text-indigo-400">ตรวจและตัดสิน</span>
          {opsSteps.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={stepTab === t.id}
              style={stepTab === t.id ? { color: '#ffffff' } : undefined}
              onClick={() => setStepTab(t.id)}
              className={`min-h-10 shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition after:hidden! ${
                stepTab === t.id ? 'bg-indigo-600! text-white! shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* เนื้อหาแต่ละขั้นตอนภายในรอบปีที่เลือก */}
      {selectedRound && stepTab === 'schedule' && (
        <AwardScheduleTab
          round={selectedRound}
          locked={locked}
          onSave={(patch) => updateSelectedRound(patch, `บันทึกวันรับสมัครและประกาศปี ${selectedRound.year} สำเร็จ`)}
          onResumeAuto={() => updateSelectedRound({ status: 'open' }, `เปิดใช้สถานะอัตโนมัติตามวันที่สำหรับปี ${selectedRound.year} แล้ว`)}
        />
      )}

      {selectedRound && stepTab === 'criteria' && (
        <AwardCriteriaInlinePanel
          round={selectedRound}
          locked={locked}
          onSave={(patch) => updateSelectedRound(patch, `บันทึกเกณฑ์และตัวชี้วัดปี ${selectedRound.year} สำเร็จ`)}
        />
      )}

      {selectedRound && stepTab === 'eligible' && (
        <AwardEligibleCentersTab
          targetYear={activeYear}
          endDate={roundEndDate}
          eligibilityConfig={eligConfig}
          readOnly={locked}
          onApprovedCountChange={setApprovedCount}
          onSaveEligibility={(patch) =>
            updateSelectedRound(
              { eligibility_config: { ...eligConfig, ...patch } },
              `บันทึกเงื่อนไขคัดกรองชุดนี้เป็นเกณฑ์กลางปี ${activeYear} เรียบร้อยแล้ว`
            )
          }
        />
      )}

      {selectedRound && stepTab === 'submissions' && (
        <AwardSubmissionsTab
          targetYear={activeYear}
          roundEndDate={roundEndDate}
          submissions={submissions}
          totalCriteriaCount={totalCriteriaCount}
          totalCriteriaMax={totalCriteriaMax}
          passScore={passScore}
          locked={locked}
          onReturnForEdit={handleReturnForEdit}
          onInspect={setInspectRow}
          onOpenScreening={setScreeningRow}
          onOpenPrint={setPrintRow}
          onRefresh={loadRoundSubmissions}
        />
      )}

      {selectedRound && stepTab === 'assessors' && (
        <AwardAssessorsTab
          targetYear={activeYear}
          stage1Criteria={stage1Criteria}
          passScore={passScore}
          locked={locked}
          onRefreshSubmissions={loadRoundSubmissions}
        />
      )}

      {selectedRound && stepTab === 'results' && (
        <AwardResultsTab
          targetYear={activeYear}
          stage1PassScore={passScore}
          locked={locked}
          onCloseRound={() => updateSelectedRound({ status: 'closed' }, `ปิดรอบและประกาศผลทางการปี ${activeYear} เรียบร้อยแล้ว`)}
        />
      )}

      {inspectRow && (
        <AssessmentWizardModal
          open={Boolean(inspectRow)}
          onClose={() => setInspectRow(null)}
          targetYear={inspectRow.year}
          userId={inspectRow.user_id}
          readOnly
          criteriaSections={stage1Criteria}
          consentItems={consentItems}
          stage1PassScore={passScore}
          initialCriteria={(inspectRow.criteria as Record<string, CriterionAnswer>) || {}}
          initialDeclaration={inspectDeclaration}
          onSaveAssessment={async () => {}}
        />
      )}

      {screeningRow && (
        <AwardStaffScreeningModal
          submission={screeningRow}
          criteriaSections={stage1Criteria}
          passScore={passScore}
          readOnly={locked}
          onClose={() => setScreeningRow(null)}
          onSaved={loadRoundSubmissions}
        />
      )}

      {printRow && (
        <AwardStage1PrintModal
          submission={printRow}
          criteriaSections={stage1Criteria}
          passScore={passScore}
          onClose={() => setPrintRow(null)}
        />
      )}
    </div>
  );
}
