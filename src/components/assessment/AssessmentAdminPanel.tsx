'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Save, Loader2, Eye, RotateCcw, SlidersHorizontal, Award } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatThaiDate } from '@/utils/formatters';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { resolveRegisteredCutoffDate } from '@/lib/centerEligibility';
import { useFeedback } from '@/components/ui/ToastProvider';
import type {
  AwardConsentItem,
  AwardCriteriaSection,
  AwardDeclarationData,
  AwardEligibilityConfig,
} from '@/config/awardCriteria';
import { AssessmentWizardModal, type CriterionAnswer } from './AssessmentWizardModal';
import { AwardEligibleCentersTab } from './AwardEligibleCentersTab';
import { AwardConfigEditorModal } from './AwardConfigEditorModal';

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

export function AssessmentAdminPanel({
  settings,
  onSettingsSaved,
}: {
  settings: AwardSettingsState;
  onSettingsSaved: () => void;
}) {
  const [subTab, setSubTab] = useState<'grades' | 'settings' | 'submissions'>('grades');
  const [form, setForm] = useState<AwardSettingsState>(settings);
  const [saving, setSaving] = useState(false);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [approvedCount, setApprovedCount] = useState(0);
  const [inspectRow, setInspectRow] = useState<any | null>(null);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const { toast, confirm } = useFeedback();

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const loadAdminLists = useCallback(async () => {
    const targetYr = settings.target_year || '2570';
    const [{ data: subs }, { count: grCount }] = await Promise.all([
      supabase
        .from('mediation_self_assessments')
        .select('id, user_id, unit_code, year, status, total_score, criteria, consents, previously_awarded, previous_award_year, continuation_note, certified_by_name, updated_at, app_user_profiles(name, province)')
        .order('updated_at', { ascending: false }),
      supabase
        .from('mediation_center_grades')
        .select('id', { count: 'exact', head: true })
        .eq('year', targetYr),
    ]);
    setSubmissions(subs || []);
    setApprovedCount(grCount || 0);
  }, [settings.target_year]);

  useEffect(() => {
    loadAdminLists();
  }, [loadAdminLists]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.from('mediation_award_settings').upsert({
      id: 1,
      target_year: form.target_year.trim(),
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      welcome_message: form.welcome_message || null,
      regulation_link: form.regulation_link || null,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (error) toast(error.message, 'error');
    else {
      toast('บันทึกการตั้งค่ารอบปีและวันรับสมัครสำเร็จ');
      onSettingsSaved();
    }
  };

  const handleSaveDynamicConfig = async (
    eligibility: AwardEligibilityConfig,
    criteria: AwardCriteriaSection[]
  ) => {
    const { error } = await supabase.from('mediation_award_settings').upsert({
      id: 1,
      target_year: form.target_year.trim() || '2570',
      eligibility_config: eligibility,
      criteria_config: criteria,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      toast(error.message, 'error');
      throw error;
    }
    toast('บันทึกคุณสมบัติและตัวชี้วัดองค์กรต้นแบบสำเร็จ');
    onSettingsSaved();
  };

  const handleQuickSaveEligibility = async (patch: Partial<AwardEligibilityConfig>) => {
    const nextElig: AwardEligibilityConfig = {
      ...form.eligibility_config,
      ...patch,
    };
    const { error } = await supabase.from('mediation_award_settings').upsert({
      id: 1,
      target_year: form.target_year.trim() || '2570',
      eligibility_config: nextElig,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    toast('บันทึกเงื่อนไขคัดกรองชุดนี้เป็นเกณฑ์กลางเรียบร้อยแล้ว');
    onSettingsSaved();
  };

  const handleReturnForEdit = async (sub: any) => {
    const ok = await confirm({
      title: 'ส่งกลับแก้ไขแบบประเมิน',
      message: `ต้องการส่งแบบประเมินของ [${sub.unit_code}] กลับไปเป็นฉบับร่างเพื่อให้ประธานศูนย์แก้ไขใช่หรือไม่? (ข้อมูลเดิมที่กรอกไว้จะยังคงอยู่ทั้งหมด)`,
      confirmLabel: 'ส่งกลับแก้ไข',
    });
    if (!ok) return;
    const { error } = await supabase
      .from('mediation_self_assessments')
      .update({ status: 'Draft', updated_at: new Date().toISOString() })
      .eq('id', sub.id);
    if (error) { toast(error.message, 'error'); return; }
    toast('ส่งกลับให้ศูนย์แก้ไขเรียบร้อยแล้ว');
    loadAdminLists();
  };

  const totalCriteriaCount = form.criteria_config.reduce((s, sec) => s + sec.items.length, 0);
  const totalCriteriaMax = form.criteria_config.reduce(
    (s, sec) => s + sec.items.reduce((a, b) => a + b.maxScore, 0),
    0
  );
  const passScore = form.eligibility_config.stage1_pass_score || 65;
  const effectiveCutoff = resolveRegisteredCutoffDate(
    form.end_date,
    form.eligibility_config.min_registered_years,
    form.eligibility_config.registered_before_date
  );

  const inspectDeclaration: AwardDeclarationData | undefined = inspectRow
    ? {
        consents: (inspectRow.consents as Record<string, boolean>) || {},
        previously_awarded: Boolean(inspectRow.previously_awarded),
        previous_award_year: String(inspectRow.previous_award_year || ''),
        continuation_note: String(inspectRow.continuation_note || ''),
        certified_by_name: String(inspectRow.certified_by_name || ''),
      }
    : undefined;

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="จัดการระบบองค์กรต้นแบบ" className="tablist-scroller rounded-t-2xl border-b border-slate-200 bg-white px-2">
        <button type="button" role="tab" aria-selected={subTab === 'grades'} onClick={() => setSubTab('grades')} className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-bold ${subTab === 'grades' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>
          1. คัดกรองและอนุมัติสิทธิ์ ({approvedCount.toLocaleString('th-TH')})
        </button>
        <button type="button" role="tab" aria-selected={subTab === 'settings'} onClick={() => setSubTab('settings')} className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-bold ${subTab === 'settings' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>
          2. ตั้งค่ารอบปีและเกณฑ์ประกวด
        </button>
        <button type="button" role="tab" aria-selected={subTab === 'submissions'} onClick={() => setSubTab('submissions')} className={`whitespace-nowrap border-b-2 px-4 py-3 text-sm font-bold ${subTab === 'submissions' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>
          3. แบบประเมินที่ส่งแล้ว ({submissions.length.toLocaleString('th-TH')})
        </button>
      </div>

      {subTab === 'settings' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveSettings} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1"><label htmlFor="aw-yr" className="block text-sm font-semibold text-slate-800">ปีที่จัดประกวด (พ.ศ.)</label><input id="aw-yr" type="text" required value={form.target_year} onChange={(e) => setForm((p) => ({ ...p, target_year: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
              <div className="space-y-1"><label htmlFor="aw-st" className="block text-sm font-semibold text-slate-800">วันเปิดรับสมัคร</label><input id="aw-st" type="date" required value={form.start_date} onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
              <div className="space-y-1"><label htmlFor="aw-ed" className="block text-sm font-semibold text-slate-800">วันปิดรับสมัคร</label><input id="aw-ed" type="date" required value={form.end_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
            </div>
            <div className="space-y-1"><label htmlFor="aw-msg" className="block text-sm font-semibold text-slate-800">ข้อความประกาศต้อนรับ</label><textarea id="aw-msg" rows={3} value={form.welcome_message} onChange={(e) => setForm((p) => ({ ...p, welcome_message: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
            <div className="space-y-1"><label htmlFor="aw-lnk" className="block text-sm font-semibold text-slate-800">ลิงก์ดาวน์โหลดหลักเกณฑ์ / เอกสาร</label><input id="aw-lnk" type="url" value={form.regulation_link} onChange={(e) => setForm((p) => ({ ...p, regulation_link: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
            <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
              <span>บันทึกวันรับสมัครและประกาศ</span>
            </button>
          </form>

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-indigo-950">
                <SlidersHorizontal className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <span>ตั้งค่าคุณสมบัติและตัวชี้วัดแบบประเมินตนเอง (ปรับแก้ได้เองทุกปี)</span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                อ้างอิงผลประเมินปี <strong>{form.eligibility_config.required_eval_year}</strong> • ระดับขั้นต่ำ <strong>{form.eligibility_config.min_grade}</strong> ({form.eligibility_config.min_score} คะแนน) •{' '}
                {effectiveCutoff ? (
                  <>ขึ้นทะเบียนไม่เกินวันที่ <strong>{formatThaiDate(effectiveCutoff, true)}</strong>{form.eligibility_config.registered_before_date ? ' (กำหนดตรง)' : ` (ครบ ${form.eligibility_config.min_registered_years} ปี)`}</>
                ) : (
                  <>ไม่จำกัดอายุการขึ้นทะเบียน</>
                )}{' '}
                • เกณฑ์ผ่านขั้นที่ 1 <strong>{passScore} คะแนน</strong> • ตัวชี้วัดทั้งหมด <strong>{totalCriteriaCount} ข้อ ({totalCriteriaMax} คะแนน)</strong>
              </p>
            </div>
            <button type="button" onClick={() => setConfigModalOpen(true)} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-indigo-700">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>แก้ไขคุณสมบัติและตัวชี้วัด</span>
            </button>
          </div>
        </div>
      )}

      {subTab === 'submissions' && (
        <div className="space-y-3">
          {submissions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-500">ยังไม่มีศูนย์ส่งแบบประเมินเข้ามา</div>
          ) : (
            submissions.map((sub) => {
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
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${pass ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                        ปี {sub.year} • {Number.isInteger(score) ? score : score.toFixed(2)} / {totalCriteriaMax} คะแนน {pass ? '(ถึงเกณฑ์ขั้นที่ 1)' : ''}
                      </span>
                      {sub.previously_awarded && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-bold text-purple-800">
                          <Award className="h-3 w-3" aria-hidden="true" />เคยได้รับรางวัลปี {sub.previous_award_year || '-'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-bold text-slate-900">
                      [{sub.unit_code}] {sub.app_user_profiles?.name || sub.unit_code} {provLabel ? `(${provLabel})` : ''}
                    </p>
                    <p className="text-xs text-slate-500">
                      ผู้รับรอง: {sub.certified_by_name || '-'} • อัปเดตล่าสุด: {formatThaiDate(sub.updated_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {sub.status === 'Submitted' && (
                      <button type="button" onClick={() => handleReturnForEdit(sub)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /><span>ส่งกลับแก้ไข</span>
                      </button>
                    )}
                    <button type="button" onClick={() => setInspectRow(sub)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
                      <Eye className="h-4 w-4" aria-hidden="true" /><span>เปิดตรวจ {totalCriteriaCount} ข้อ</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'grades' && (
        <AwardEligibleCentersTab
          targetYear={form.target_year || '2570'}
          endDate={form.end_date}
          eligibilityConfig={form.eligibility_config}
          onApprovedCountChange={setApprovedCount}
          onSaveEligibility={handleQuickSaveEligibility}
        />
      )}

      {inspectRow && (
        <AssessmentWizardModal
          open={Boolean(inspectRow)}
          onClose={() => setInspectRow(null)}
          targetYear={inspectRow.year}
          userId={inspectRow.user_id}
          readOnly
          criteriaSections={form.criteria_config}
          consentItems={form.consent_config}
          stage1PassScore={passScore}
          initialCriteria={(inspectRow.criteria as Record<string, CriterionAnswer>) || {}}
          initialDeclaration={inspectDeclaration}
          onSaveAssessment={async () => {}}
        />
      )}

      <AwardConfigEditorModal
        open={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        targetYear={form.target_year || '2570'}
        initialEligibility={form.eligibility_config}
        initialCriteria={form.criteria_config}
        onSave={handleSaveDynamicConfig}
      />
    </div>
  );
}
