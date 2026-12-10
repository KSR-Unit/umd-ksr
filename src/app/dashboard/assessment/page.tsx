'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { AssessmentWizardModal, type CriterionAnswer } from '@/components/assessment/AssessmentWizardModal';
import { AssessmentAdminPanel } from '@/components/assessment/AssessmentAdminPanel';
import { AssessmentEligibilityView } from '@/components/assessment/AssessmentSubViews';
import { useFeedback } from '@/components/ui/ToastProvider';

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

      const [{ data: centerRow }, { data: sa }] = await Promise.all([
        supabase
          .from('mediation_centers')
          .select('id, center_code, order_date, order_year')
          .eq('center_code', profile.unit_code)
          .maybeSingle(),
        supabase
          .from('mediation_self_assessments')
          .select('status, total_score, criteria')
          .eq('user_id', profile.id)
          .eq('year', targetYear)
          .maybeSingle(),
      ]);

      let bestGrade: { grade: string; score: number; year: string; establishedOk: boolean } | null = null;
      if (centerRow?.id) {
        const { data: assRows } = await supabase
          .from('mediation_center_assessments')
          .select('grade_tier, fiscal_year, raw_data')
          .eq('center_id', centerRow.id)
          .eq('assessment_type', 'annual');

        const closingDate = st?.end_date ? new Date(`${st.end_date}T23:59:59`) : new Date();
        let establishedOk = false;
        if (centerRow.order_date) {
          const estDate = new Date(centerRow.order_date);
          const oneYearAfter = new Date(estDate);
          oneYearAfter.setFullYear(oneYearAfter.getFullYear() + 1);
          establishedOk = !Number.isNaN(estDate.getTime()) && closingDate >= oneYearAfter;
        } else if (centerRow.order_year) {
          const estYearBE = parseInt(String(centerRow.order_year), 10);
          const closingYearBE = closingDate.getFullYear() + 543;
          establishedOk = !Number.isNaN(estYearBE) && closingYearBE - estYearBE >= 1;
        }

        const requiredYear = st?.target_year || '2569';
        const rowsForYear = (assRows || []).filter((r) => {
          if (r.fiscal_year) return String(r.fiscal_year).includes(requiredYear);
          const raw = (r.raw_data || {}) as Record<string, any>;
          const m = String(raw.round || raw.assessed_at || '').match(/(25\d{2}|20\d{2})/);
          if (!m) return true; // กรณีข้อมูลนำเข้าเดิมยังไม่ระบุปี
          const y = Number(m[1]) < 2400 ? String(Number(m[1]) + 543) : m[1];
          return y === requiredYear;
        });

        const gradeARow = rowsForYear.find((r) => {
          const g = String(r.grade_tier || '').toUpperCase();
          const sc = Number((r.raw_data as Record<string, any>)?.total_score ?? 0);
          return g.includes('A') || g.includes('ดีเด่น') || sc >= 81;
        }) || rowsForYear[0];

        if (gradeARow) {
          bestGrade = {
            grade: gradeARow.grade_tier || '-',
            score: Number((gradeARow.raw_data as Record<string, any>)?.total_score ?? 0),
            year: gradeARow.fiscal_year || checkedYear,
            establishedOk,
          };
        } else {
          bestGrade = { grade: '-', score: 0, year: checkedYear, establishedOk };
        }
      }

      setGradeRecord(bestGrade ? { grade: bestGrade.grade, score: bestGrade.score, year: bestGrade.year } : null);
      setEstablishedOk(bestGrade?.establishedOk ?? false);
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
    if (profile?.role === 'admin') setViewMode('admin');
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

  const checkedYear = String((parseInt(settings.target_year, 10) || 2569) - 1);

  const handleSaveAssessment = async (
    criteria: Record<string, CriterionAnswer>,
    totalScore: number,
    submitFinal: boolean
  ) => {
    const status = submitFinal ? 'Submitted' : 'Draft';
    const { error } = await supabase.from('mediation_self_assessments').upsert(
      {
        user_id: profile.id,
        unit_code: profile.unit_code,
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
            <button type="button" onClick={() => setViewMode('admin')} className={`rounded-lg px-3.5 py-2 text-xs font-bold ${viewMode === 'admin' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>แผงจัดการผู้ดูแลระบบ</button>
            <button type="button" onClick={() => setViewMode('user')} className={`rounded-lg px-3.5 py-2 text-xs font-bold ${viewMode === 'user' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>มุมมองของศูนย์</button>
          </div>
        )}
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดข้อมูลการประเมินศูนย์ต้นแบบ..." />
      ) : viewMode === 'admin' && profile.role === 'admin' ? (
        <AssessmentAdminPanel settings={settings} onSettingsSaved={loadData} />
      ) : (
        <AssessmentEligibilityView
          isOpen={isOpen}
          isEligible={isEligible}
          checkedYear={checkedYear}
          settings={settings}
          gradeRecord={gradeRecord}
          myAssessment={myAssessment}
          onStartWizard={() => setWizardOpen(true)}
        />
      )}

      <AssessmentWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        targetYear={settings.target_year}
        userId={profile.id}
        readOnly={myAssessment?.status === 'Submitted'}
        initialCriteria={myAssessment?.criteria || {}}
        onSaveAssessment={handleSaveAssessment}
      />
    </div>
  );
}
