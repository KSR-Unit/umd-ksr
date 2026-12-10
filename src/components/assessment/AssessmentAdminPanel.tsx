'use client';

import React, { useEffect, useState } from 'react';
import { Save, Loader2, Eye } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { formatThaiDate } from '@/utils/formatters';
import { useFeedback } from '@/components/ui/ToastProvider';
import { AssessmentWizardModal, type CriterionAnswer } from './AssessmentWizardModal';

interface AssessmentSettingsState {
  target_year: string;
  start_date: string;
  end_date: string;
  welcome_message: string;
  regulation_link: string;
}

export function AssessmentAdminPanel({
  settings,
  onSettingsSaved,
}: {
  settings: AssessmentSettingsState;
  onSettingsSaved: () => void;
}) {
  const [subTab, setSubTab] = useState<'settings' | 'submissions' | 'grades'>('submissions');
  const [form, setForm] = useState<AssessmentSettingsState>(settings);
  const [saving, setSaving] = useState(false);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [gradeForm, setGradeForm] = useState({ unit_code: '', year: '', grade: 'ระดับดีเด่น A', score: 85 });
  const [inspectRow, setInspectRow] = useState<any | null>(null);
  const { toast } = useFeedback();

  useEffect(() => {
    setForm(settings);
    const prevYr = String((parseInt(settings.target_year, 10) || 2569) - 1);
    setGradeForm((g) => ({ ...g, year: prevYr }));
  }, [settings]);

  const loadAdminLists = async () => {
    const targetYr = form.target_year || '2569';
    const [{ data: subs }, { data: assRows }] = await Promise.all([
      supabase.from('mediation_self_assessments').select('*, app_user_profiles(name, province)').order('updated_at', { ascending: false }),
      supabase
        .from('mediation_center_assessments')
        .select('id, center_code, center_name, province, fiscal_year, grade_tier, raw_data')
        .eq('assessment_type', 'annual')
        .or('grade_tier.ilike.%A%,grade_tier.ilike.%ดีเด่น%')
        .limit(1000),
    ]);
    setSubmissions(subs || []);
    const filtered = (assRows || []).filter((r) => {
      if (r.fiscal_year) return String(r.fiscal_year).includes(targetYr);
      const raw = (r.raw_data || {}) as Record<string, any>;
      const m = String(raw.round || raw.assessed_at || '').match(/(25\d{2}|20\d{2})/);
      if (!m) return true; // แสดงรายการนำเข้าเดิมที่ยังไม่ระบุปี
      const y = Number(m[1]) < 2400 ? String(Number(m[1]) + 543) : m[1];
      return y === targetYr;
    });
    setGrades(
      filtered.map((r) => ({
        id: r.id,
        unit_code: r.center_code || '-',
        year: r.fiscal_year || targetYr,
        grade: r.grade_tier || '-',
        score: Number((r.raw_data as Record<string, any>)?.total_score ?? 0),
        app_user_profiles: { name: r.center_name || '-', province: r.province || '' },
      }))
    );
  };

  useEffect(() => {
    loadAdminLists();
  }, []);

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
    else { toast('บันทึกการตั้งค่าระบบประกวดองค์กรต้นแบบสำเร็จ'); onSettingsSaved(); }
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const ucode = gradeForm.unit_code.trim().toUpperCase();
    if (!ucode) return;
    const { data: prof } = await supabase.from('app_user_profiles').select('id').ilike('unit_code', ucode).maybeSingle();
    const { error } = await supabase.from('mediation_center_grades').upsert(
      { user_id: prof?.id || null, unit_code: ucode, year: gradeForm.year.trim(), grade: gradeForm.grade.trim(), score: Number(gradeForm.score) || 0, updated_at: new Date().toISOString() },
      { onConflict: 'unit_code,year' }
    );
    if (error) toast(error.message, 'error');
    else { toast(`บันทึกเกรดของศูนย์ ${ucode} เรียบร้อยแล้ว`); setGradeForm((g) => ({ ...g, unit_code: '' })); loadAdminLists(); }
  };

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="จัดการระบบองค์กรต้นแบบ" className="tablist-scroller rounded-t-2xl border-b border-slate-200 bg-white px-2">
        <button type="button" role="tab" aria-selected={subTab === 'submissions'} onClick={() => setSubTab('submissions')} className="px-4 py-3 text-sm font-bold text-slate-600">แบบประเมินที่ส่งแล้ว ({submissions.length})</button>
        <button type="button" role="tab" aria-selected={subTab === 'settings'} onClick={() => setSubTab('settings')} className="px-4 py-3 text-sm font-bold text-slate-600">ตั้งค่ารอบปีและวันรับสมัคร</button>
        <button type="button" role="tab" aria-selected={subTab === 'grades'} onClick={() => setSubTab('grades')} className="px-4 py-3 text-sm font-bold text-slate-600">ทะเบียนเกรดศูนย์ ({grades.length})</button>
      </div>

      {subTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-1"><label htmlFor="aw-yr" className="block text-sm font-semibold text-slate-800">ปีที่จัดประกวด (พ.ศ.)</label><input id="aw-yr" type="text" required value={form.target_year} onChange={(e) => setForm((p) => ({ ...p, target_year: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
            <div className="space-y-1"><label htmlFor="aw-st" className="block text-sm font-semibold text-slate-800">วันเปิดรับสมัคร</label><input id="aw-st" type="date" required value={form.start_date} onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
            <div className="space-y-1"><label htmlFor="aw-ed" className="block text-sm font-semibold text-slate-800">วันปิดรับสมัคร</label><input id="aw-ed" type="date" required value={form.end_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
          </div>
          <div className="space-y-1"><label htmlFor="aw-msg" className="block text-sm font-semibold text-slate-800">ข้อความประกาศต้อนรับ</label><textarea id="aw-msg" rows={3} value={form.welcome_message} onChange={(e) => setForm((p) => ({ ...p, welcome_message: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
          <div className="space-y-1"><label htmlFor="aw-lnk" className="block text-sm font-semibold text-slate-800">ลิงก์ดาวน์โหลดหลักเกณฑ์ / เอกสาร</label><input id="aw-lnk" type="url" value={form.regulation_link} onChange={(e) => setForm((p) => ({ ...p, regulation_link: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            <span>บันทึกการตั้งค่า</span>
          </button>
        </form>
      )}

      {subTab === 'submissions' && (
        <div className="space-y-3">
          {submissions.map((sub) => (
            <div key={sub.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${sub.status === 'Submitted' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{sub.status === 'Submitted' ? 'ส่งแล้ว' : 'ฉบับร่าง'}</span>
                  <span className="text-xs font-bold text-blue-700">ปี {sub.year} • คะแนนรวม {sub.total_score} / 100</span>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-900">[{sub.unit_code}] {sub.app_user_profiles?.name || sub.unit_code} {sub.app_user_profiles?.province ? `(จ.${sub.app_user_profiles.province})` : ''}</p>
                <p className="text-xs text-slate-500">อัปเดตล่าสุด: {formatThaiDate(sub.updated_at)}</p>
              </div>
              <button type="button" onClick={() => setInspectRow(sub)} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700 hover:bg-blue-100">
                <Eye className="h-4 w-4" aria-hidden="true" /><span>เปิดตรวจ 16 ข้อ</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {subTab === 'grades' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveGrade} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5">
            <input type="text" required placeholder="รหัสศูนย์ เช่น ศกช.กท 010101" value={gradeForm.unit_code} onChange={(e) => setGradeForm((g) => ({ ...g, unit_code: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            <select aria-label="ปี พ.ศ." value={gradeForm.year} onChange={(e) => setGradeForm((g) => ({ ...g, year: e.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
              <option value="2569">2569</option>
              <option value="2568">2568</option>
              <option value="2567">2567</option>
            </select>
            <select aria-label="ระดับเกรด" value={gradeForm.grade} onChange={(e) => setGradeForm((g) => ({ ...g, grade: e.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
              <option value="ระดับดีเด่น A">ระดับดีเด่น A</option>
              <option value="ระดับดีมาก B">ระดับดีมาก B</option>
              <option value="ระดับดี C">ระดับดี C</option>
              <option value="ระดับพอใช้ D">ระดับพอใช้ D</option>
              <option value="ระดับต้องพัฒนา E">ระดับต้องพัฒนา E</option>
            </select>
            <input type="number" onFocus={(e) => e.target.select()} step="0.01" required placeholder="คะแนน" value={gradeForm.score} onChange={(e) => setGradeForm((g) => ({ ...g, score: Number(e.target.value) }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700">บันทึกเกรด</button>
          </form>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {grades.map((g) => (
              <div key={g.id} className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                <div className="flex justify-between font-bold text-slate-900"><span>{g.unit_code} (ปี {g.year})</span><span className="text-emerald-700">{g.grade} ({g.score})</span></div>
                <p className="mt-1 truncate text-slate-500">{g.app_user_profiles?.name || '-'}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {inspectRow && (
        <AssessmentWizardModal open={Boolean(inspectRow)} onClose={() => setInspectRow(null)} targetYear={inspectRow.year} userId={inspectRow.user_id} readOnly initialCriteria={(inspectRow.criteria as Record<string, CriterionAnswer>) || {}} onSaveAssessment={async () => {}} />
      )}
    </div>
  );
}
