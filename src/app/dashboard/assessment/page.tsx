'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { AssessmentWizardModal, type CriterionAnswer } from '@/components/assessment/AssessmentWizardModal';
import { AssessmentAdminPanel, type AwardSettingsState } from '@/components/assessment/AssessmentAdminPanel';
import { AssessmentEligibilityView } from '@/components/assessment/AssessmentSubViews';
import { AssessmentProvinceView } from '@/components/assessment/AssessmentProvinceView';
import { useFeedback } from '@/components/ui/ToastProvider';
import { isActiveRegisteredCenter, isCenterEstablishedAtLeastYears } from '@/lib/centerEligibility';
import { computeAutoRoundStatus } from '@/lib/awardRoundStatus';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { canUserManageAward } from '@/types/domain';
import {
  AWARD_CRITERIA_SECTIONS,
  DEFAULT_AWARD_CONSENTS_2570,
  DEFAULT_AWARD_ELIGIBILITY_2570,
  matchesGradeAndScore,
  resolveAwardConsents,
  resolveAwardCriteria,
  resolveAwardEligibility,
  type AwardDeclarationData,
} from '@/config/awardCriteria';

interface CommitteeRpcRow {
  title: string | null;
  first_name: string | null;
  last_name: string | null;
  committee_role: string | null;
  auth_user_id: string | null;
  term_status: string | null;
}

function isTruePresidentRole(role?: string | null): boolean {
  const r = String(role || '').trim();
  return r.includes('ประธาน') && !r.includes('รองประธาน');
}

export default function AssessmentPage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [viewMode, setViewMode] = useState<'user' | 'admin'>('user');
  const [loading, setLoading] = useState(true);
  const hasLoadedOnceRef = useRef(false);
  const [wizardOpen, setWizardOpen] = useState(false);

  const [settings, setSettings] = useState<AwardSettingsState>({
    target_year: '2570',
    start_date: '',
    end_date: '',
    welcome_message: '',
    regulation_link: '',
    eligibility_config: DEFAULT_AWARD_ELIGIBILITY_2570,
    criteria_config: AWARD_CRITERIA_SECTIONS,
    consent_config: DEFAULT_AWARD_CONSENTS_2570,
  });
  const [gradeRecord, setGradeRecord] = useState<{ grade: string; score: number; year: string } | null>(null);
  const [activeRoundMeta, setActiveRoundMeta] = useState<{ id: string | null; status: string }>({ id: null, status: 'open' });
  const [establishedOk, setEstablishedOk] = useState(false);
  const [isPresident, setIsPresident] = useState(false);
  const [centerMeta, setCenterMeta] = useState<{
    id: string | null;
    code: string;
    name: string;
    address: string;
    phone: string;
    presidentName: string;
  }>({ id: null, code: '', name: '', address: '', phone: '', presidentName: '' });
  const [myAssessment, setMyAssessment] = useState<{
    status: string;
    total_score: number;
    criteria: Record<string, CriterionAnswer>;
    declaration: AwardDeclarationData;
    return_deadline: string | null;
    admin_feedback: string | null;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!profile) return;
    if (!hasLoadedOnceRef.current) setLoading(true);
    try {
      const { data: st } = await supabase
        .from('mediation_award_settings')
        .select('target_year, start_date, end_date, welcome_message, regulation_link, eligibility_config, criteria_config, consent_config')
        .eq('id', 1)
        .maybeSingle();

      const targetYear = st?.target_year || '2570';
      const eligConfig = resolveAwardEligibility(st?.eligibility_config, targetYear);
      const criteriaConfig = resolveAwardCriteria(st?.criteria_config);
      const consentConfig = resolveAwardConsents(st?.consent_config);
      const startDate = st?.start_date ? String(st.start_date).slice(0, 10) : '';
      const endDate = st?.end_date ? String(st.end_date).slice(0, 10) : '';

      setSettings({
        target_year: targetYear,
        start_date: startDate,
        end_date: endDate,
        welcome_message: st?.welcome_message || '',
        regulation_link: st?.regulation_link || '',
        eligibility_config: eligConfig,
        criteria_config: criteriaConfig,
        consent_config: consentConfig,
      });

      const centerCode = (profile.center_code || '').trim();
      const unitCode = (profile.unit_code || '').trim();
      const candidateCodes = Array.from(
        new Set([centerCode, unitCode, centerCode.toUpperCase(), unitCode.toUpperCase()].filter(Boolean))
      );

      const cSel = 'id, center_code, name, phone, subdistrict, district, province, status, established_date, order_no, order_year, termination_order_no, termination_order_year, order_date_day, order_date_month, order_date_year';
      const centerLookupQuery = profile.legacy_center_key
        ? supabase.from('mediation_centers').select(cSel).eq('legacy_rowkey', profile.legacy_center_key).maybeSingle()
        : centerCode || unitCode
          ? supabase.from('mediation_centers').select(cSel).ilike('center_code', centerCode || unitCode).maybeSingle()
          : Promise.resolve({ data: null });

      const gradeYears = targetYear === '2569' ? ['2569', '2568'] : [targetYear];
      const [{ data: grantedRow }, { data: sa }, { data: centerRow }, committeeRes, { data: roundMeta }] = await Promise.all([
        candidateCodes.length > 0
          ? supabase.from('mediation_center_grades').select('grade, score, year').in('unit_code', candidateCodes).in('year', gradeYears).order('year', { ascending: false }).limit(1).maybeSingle()
          : Promise.resolve({ data: null }),
        candidateCodes.length > 0
          ? supabase.from('mediation_self_assessments').select('status, total_score, criteria, consents, previously_awarded, previous_award_year, continuation_note, certified_by_name, return_deadline, admin_feedback').in('unit_code', candidateCodes).eq('year', targetYear).limit(1).maybeSingle()
          : Promise.resolve({ data: null }),
        centerLookupQuery,
        profile.role === 'user' ? supabase.rpc('get_my_center_committees') : Promise.resolve({ data: [] }),
        supabase.from('mediation_award_rounds').select('id, status').eq('year', targetYear).maybeSingle(),
      ]);
      setActiveRoundMeta({ id: roundMeta?.id || null, status: roundMeta?.status || 'open' });

      const activeCommittees = ((committeeRes.data as CommitteeRpcRow[]) || []).filter(
        (m) =>
          m.term_status !== 'expired' &&
          !String(m.term_status || '').includes('หมดวาระ') &&
          !String(m.committee_role || '').includes('หมดวาระ')
      );
      const myMember = activeCommittees.find((m) => m.auth_user_id === profile.id);
      const activePres = activeCommittees.find((m) => isTruePresidentRole(m.committee_role));
      const presName = activePres
        ? `${activePres.title || ''}${activePres.first_name || ''} ${activePres.last_name || ''}`.trim()
        : '';

      if (profile.role === 'admin') {
        setIsPresident(true);
      } else if (myMember) {
        setIsPresident(isTruePresidentRole(myMember.committee_role));
      } else {
        setIsPresident(!unitCode.toUpperCase().startsWith('CM-'));
      }

      const activeOk = !eligConfig.require_active_center || Boolean(centerRow && isActiveRegisteredCenter(centerRow));
      const ageOk = Boolean(
        centerRow &&
          isCenterEstablishedAtLeastYears(
            centerRow,
            endDate,
            eligConfig.min_registered_years,
            eligConfig.registered_before_date
          )
      );
      setEstablishedOk(activeOk && ageOk);

      setCenterMeta({
        id: centerRow?.id || null,
        code: (centerRow?.center_code || centerCode || unitCode).trim(),
        name: centerRow?.name || profile.name || '',
        address: centerRow ? formatThaiArea(centerRow.subdistrict, centerRow.district, centerRow.province, false) : '',
        phone: String(centerRow?.phone || profile.phone || '').replace(/\D/g, '').slice(0, 10),
        presidentName: presName,
      });

      setGradeRecord(
        grantedRow
          ? { grade: grantedRow.grade, score: Number(grantedRow.score) || 0, year: grantedRow.year }
          : null
      );
      setMyAssessment(
        sa
          ? {
              status: sa.status,
              total_score: Number(sa.total_score) || 0,
              criteria: (sa.criteria as Record<string, CriterionAnswer>) || {},
              declaration: {
                consents: (sa.consents as Record<string, boolean>) || {},
                previously_awarded: Boolean(sa.previously_awarded),
                previous_award_year: String(sa.previous_award_year || ''),
                continuation_note: String(sa.continuation_note || ''),
                certified_by_name: String(sa.certified_by_name || presName),
              },
              return_deadline: sa.return_deadline ? String(sa.return_deadline).slice(0, 10) : null,
              admin_feedback: sa.admin_feedback ? String(sa.admin_feedback) : null,
            }
          : null
      );
    } finally {
      hasLoadedOnceRef.current = true;
      setLoading(false);
    }
  }, [profile]);

  const canManageAward = canUserManageAward(profile);
  const profileId = profile?.id || '';

  useEffect(() => {
    if (!profileId) return;
    const savedMode = typeof window !== 'undefined' ? sessionStorage.getItem('assessment_view_mode') : null;
    if (canManageAward) {
      if (savedMode === 'user' || savedMode === 'admin') setViewMode(savedMode);
      else setViewMode('admin');
    } else {
      setViewMode('user');
    }
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, canManageAward]);

  if (!profile) return null;

  const roundAutoStatus = computeAutoRoundStatus(activeRoundMeta.status, settings.start_date, settings.end_date);
  const todayBangkokIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const isReturnedDraft = myAssessment?.status === 'Draft' && Boolean(myAssessment.return_deadline);
  const isWithinReturnWindow = isReturnedDraft && todayBangkokIso <= String(myAssessment?.return_deadline || '');
  const isReturnOverdue = isReturnedDraft && !isWithinReturnWindow;
  const isOpen = roundAutoStatus.isAcceptingApplications || isWithinReturnWindow;

  const isGradeQualified =
    Boolean(gradeRecord) &&
    matchesGradeAndScore(
      gradeRecord!.grade,
      gradeRecord!.score,
      settings.eligibility_config.min_grade,
      settings.eligibility_config.min_score
    );
  const isEligible = isGradeQualified && establishedOk;
  const displayEvalYear = settings.eligibility_config.required_eval_year;

  const handleSaveAssessment = async (
    criteria: Record<string, CriterionAnswer>,
    totalScore: number,
    declaration: AwardDeclarationData,
    submitFinal: boolean
  ) => {
    const status = submitFinal ? 'Submitted' : 'Draft';
    const effectiveCode = (centerMeta.code || profile.center_code || profile.unit_code || '').trim();
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('mediation_self_assessments').upsert(
      {
        user_id: profile.id,
        center_id: centerMeta.id,
        round_id: activeRoundMeta.id,
        unit_code: effectiveCode,
        year: settings.target_year,
        submission_channel: 'online',
        total_score: totalScore,
        status,
        criteria,
        consents: declaration.consents,
        previously_awarded: declaration.previously_awarded,
        previous_award_year: declaration.previously_awarded ? declaration.previous_award_year.trim() : null,
        continuation_note: declaration.previously_awarded ? declaration.continuation_note.trim() : null,
        certified_by_name: declaration.certified_by_name.trim() || null,
        certified_at: submitFinal ? nowIso : null,
        submitted_by: submitFinal ? profile.id : null,
        ...(submitFinal ? { return_deadline: null } : {}),
        updated_at: nowIso,
      },
      { onConflict: 'unit_code,year' }
    );

    if (error) { toast(error.message, 'error'); throw error; }
    toast(submitFinal ? 'ส่งแบบประเมินองค์กรต้นแบบเรียบร้อยแล้ว' : 'บันทึกฉบับร่างเรียบร้อยแล้ว');
    await loadData();
  };

  const wizardInitialDeclaration: AwardDeclarationData = myAssessment?.declaration || {
    consents: {},
    previously_awarded: false,
    previous_award_year: '',
    continuation_note: '',
    certified_by_name: centerMeta.presidentName,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ประกวดองค์กรต้นแบบ (อกตบ.)</h1>
          <p className="text-sm text-slate-600">ระบบคัดกรองสิทธิ์และประเมินตนเองด้านสิทธิมนุษยชนของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</p>
        </div>

        {canManageAward && (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => { setViewMode('admin'); sessionStorage.setItem('assessment_view_mode', 'admin'); }} className={`min-h-10 rounded-lg px-3.5 py-2 text-xs font-bold ${viewMode === 'admin' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>แผงจัดการผู้ดูแลระบบ</button>
            <button type="button" onClick={() => { setViewMode('user'); sessionStorage.setItem('assessment_view_mode', 'user'); }} className={`min-h-10 rounded-lg px-3.5 py-2 text-xs font-bold ${viewMode === 'user' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>มุมมองของศูนย์</button>
          </div>
        )}
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดข้อมูลการประเมินศูนย์ต้นแบบ..." />
      ) : viewMode === 'admin' && canManageAward ? (
        <AssessmentAdminPanel settings={settings} onSettingsSaved={loadData} />
      ) : profile.role === 'subadmin' || Boolean(profile.central_group) ? (
        <AssessmentProvinceView
          province={profile.central_group ? 'กรุงเทพมหานคร' : profile.province || 'กรุงเทพมหานคร'}
          defaultYear={settings.target_year}
        />
      ) : (
        <AssessmentEligibilityView
          isOpen={isOpen}
          roundStatusCode={roundAutoStatus.code}
          isEligible={isEligible}
          establishedOk={establishedOk}
          checkedYear={displayEvalYear}
          eligibilityConfig={settings.eligibility_config}
          criteriaSections={settings.criteria_config}
          settings={settings}
          gradeRecord={gradeRecord}
          myAssessment={myAssessment}
          returnDeadline={myAssessment?.return_deadline || null}
          adminFeedback={myAssessment?.admin_feedback || null}
          isReturnOverdue={isReturnOverdue}
          isPresident={isPresident}
          defaultSenderName={centerMeta.name}
          defaultSenderAddress={centerMeta.address}
          defaultSenderPhone={centerMeta.phone}
          onStartWizard={() => setWizardOpen(true)}
        />
      )}

      <AssessmentWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        targetYear={settings.target_year}
        userId={profile.id}
        readOnly={myAssessment?.status === 'Submitted' || !isPresident}
        criteriaSections={settings.criteria_config}
        consentItems={settings.consent_config}
        stage1PassScore={settings.eligibility_config.stage1_pass_score}
        initialCriteria={myAssessment?.criteria || {}}
        initialDeclaration={wizardInitialDeclaration}
        onSaveAssessment={handleSaveAssessment}
      />
    </div>
  );
}
