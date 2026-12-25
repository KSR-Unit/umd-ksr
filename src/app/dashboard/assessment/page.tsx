'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { AssessmentWizardModal, type CriterionAnswer } from '@/components/assessment/AssessmentWizardModal';
import { AssessmentAdminPanel } from '@/components/assessment/AssessmentAdminPanel';
import { AssessmentEligibilityView } from '@/components/assessment/AssessmentSubViews';
import { AssessmentProvinceView } from '@/components/assessment/AssessmentProvinceView';
import { useFeedback } from '@/components/ui/ToastProvider';
import { isActiveRegisteredCenter, isCenterEstablishedAtLeastOneYear } from '@/lib/centerEligibility';

export default function AssessmentPage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [viewMode, setViewMode] = useState<'user' | 'admin'>('user');
  const [loading, setLoading] = useState(true);
  const [wizardOpen, setWizardOpen] = useState(false);

  const [settings, setSettings] = useState({
    target_year: '2569',
    start_date: '',
    end_date: '',
    welcome_message: '',
    regulation_link: '',
  });
  const [gradeRecord, setGradeRecord] = useState<{ grade: string; score: number; year: string } | null>(null);
  const [establishedOk, setEstablishedOk] = useState(false);
  const [myAssessment, setMyAssessment] = useState<{
    status: string;
    total_score: number;
    criteria: Record<string, CriterionAnswer>;
  } | null>(null);

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const { data: st } = await supabase.from('mediation_award_settings').select('*').eq('id', 1).maybeSingle();
      const targetYear = st?.target_year || String(new Date().getFullYear() + 543);
      const checkedYear = String((parseInt(targetYear, 10) || 2569) - 1);

      setSettings({
        target_year: targetYear,
        start_date: st?.start_date || '',
        end_date: st?.end_date || '',
        welcome_message: st?.welcome_message || '',
        regulation_link: st?.regulation_link || '',
      });

      const centerCode = (profile.center_code || '').trim();
      const unitCode = (profile.unit_code || '').trim();
      const candidateCodes = Array.from(
        new Set([centerCode, unitCode, centerCode.toUpperCase(), unitCode.toUpperCase()].filter(Boolean))
      );

      const centerLookupQuery = profile.legacy_center_key
        ? supabase
            .from('mediation_centers')
            .select('order_no, order_year, termination_order_no, termination_order_year, order_date_day, order_date_month, order_date_year')
            .eq('legacy_rowkey', profile.legacy_center_key)
            .maybeSingle()
        : supabase
            .from('mediation_centers')
            .select('order_no, order_year, termination_order_no, termination_order_year, order_date_day, order_date_month, order_date_year')
            .ilike('center_code', centerCode || unitCode)
            .maybeSingle();

      const [{ data: grantedRow }, { data: sa }, { data: centerRow }] = await Promise.all([
        candidateCodes.length > 0
          ? supabase
              .from('mediation_center_grades')
              .select('grade, score, year')
              .in('unit_code', candidateCodes)
              .in('year', [targetYear, checkedYear])
              .order('year', { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        supabase
          .from('mediation_self_assessments')
          .select('status, total_score, criteria')
          .eq('user_id', profile.id)
          .eq('year', targetYear)
          .maybeSingle(),
        centerLookupQuery,
      ]);

      const autoEligible = Boolean(
        centerRow &&
        isActiveRegisteredCenter(centerRow) &&
        isCenterEstablishedAtLeastOneYear(centerRow, st?.end_date)
      );

      setGradeRecord(
        grantedRow
          ? { grade: grantedRow.grade, score: Number(grantedRow.score) || 0, year: grantedRow.year }
          : null
      );
      setEstablishedOk(Boolean(grantedRow) || autoEligible);
      setMyAssessment(
        sa
          ? {
              status: sa.status,
              total_score: Number(sa.total_score) || 0,
              criteria: (sa.criteria as Record<string, CriterionAnswer>) || {},
            }
          : null
      );
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    const savedMode = typeof window !== 'undefined' ? sessionStorage.getItem('assessment_view_mode') : null;
    if (savedMode === 'user' || savedMode === 'admin') {
      setViewMode(savedMode);
    } else if (profile?.role === 'admin') {
      setViewMode('admin');
    }
    loadData();
  }, [profile, loadData]);

  if (!profile) return null;

  const now = new Date();
  const isOpen =
    Boolean(settings.start_date && settings.end_date) &&
    now >= new Date(`${settings.start_date}T00:00:00`) &&
    now <= new Date(`${settings.end_date}T23:59:59`);

  const isGradeA =
    Boolean(gradeRecord) &&
    (gradeRecord!.grade.toUpperCase().includes('A') ||
      gradeRecord!.grade.includes('ดีเด่น') ||
      gradeRecord!.score >= 81);
  const isEligible = isGradeA && establishedOk;

  const p = profile as { committee_role?: string; committee_position?: string; position?: string; role_label?: string };
  const pos = p.committee_role || p.committee_position || p.position || p.role_label || '';
  const isPresident = profile.role === 'admin' || !pos || pos.includes('ประธาน');
  const displayGradeYear = gradeRecord?.year || settings.target_year;

  const handleSaveAssessment = async (
    criteria: Record<string, CriterionAnswer>,
    totalScore: number,
    submitFinal: boolean
  ) => {
    const status = submitFinal ? 'Submitted' : 'Draft';
    const effectiveCode = (profile.center_code || profile.unit_code || '').trim();
    const { error } = await supabase.from('mediation_self_assessments').upsert(
      {
        user_id: profile.id,
        unit_code: effectiveCode,
        year: settings.target_year,
        total_score: totalScore,
        status,
        criteria,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,year' }
    );

    if (error) { toast(error.message, 'error'); throw error; }
    toast(submitFinal ? 'ส่งแบบประเมินองค์กรต้นแบบเรียบร้อยแล้ว' : 'บันทึกฉบับร่างเรียบร้อยแล้ว');
    loadData();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ประกวดองค์กรต้นแบบ (อกตบ.)</h1>
          <p className="text-sm text-slate-600">ระบบคัดกรองสิทธิ์และประเมินตนเองด้านสิทธิมนุษยชนของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</p>
        </div>

        {profile.role === 'admin' && (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => { setViewMode('admin'); sessionStorage.setItem('assessment_view_mode', 'admin'); }} className={`rounded-lg px-3.5 py-2 text-xs font-bold ${viewMode === 'admin' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>แผงจัดการผู้ดูแลระบบ</button>
            <button type="button" onClick={() => { setViewMode('user'); sessionStorage.setItem('assessment_view_mode', 'user'); }} className={`rounded-lg px-3.5 py-2 text-xs font-bold ${viewMode === 'user' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>มุมมองของศูนย์</button>
          </div>
        )}
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดข้อมูลการประเมินศูนย์ต้นแบบ..." />
      ) : viewMode === 'admin' && profile.role === 'admin' ? (
        <AssessmentAdminPanel settings={settings} onSettingsSaved={loadData} />
      ) : profile.role === 'subadmin' || Boolean((profile as { central_group?: string }).central_group) ? (
        <AssessmentProvinceView
          province={
            (profile as { central_group?: string }).central_group
              ? 'กรุงเทพมหานคร'
              : profile.province || 'กรุงเทพมหานคร'
          }
          defaultYear={settings.target_year}
        />
      ) : (
        <AssessmentEligibilityView
          isOpen={isOpen}
          isEligible={isEligible}
          checkedYear={displayGradeYear}
          settings={settings}
          gradeRecord={gradeRecord}
          myAssessment={myAssessment}
          isPresident={isPresident}
          onStartWizard={() => setWizardOpen(true)}
        />
      )}

      <AssessmentWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        targetYear={settings.target_year}
        userId={profile.id}
        readOnly={myAssessment?.status === 'Submitted' || !isPresident}
        initialCriteria={myAssessment?.criteria || {}}
        onSaveAssessment={handleSaveAssessment}
      />
    </div>
  );
}
