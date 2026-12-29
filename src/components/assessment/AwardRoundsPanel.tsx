'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, CopyPlus, Loader2, Lock, Save, SlidersHorizontal } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiDate } from '@/utils/formatters';
import { resolveRegisteredCutoffDate } from '@/lib/centerEligibility';
import {
  resolveAwardCriteria,
  resolveAwardEligibility,
  type AwardCriteriaSection,
  type AwardEligibilityConfig,
} from '@/config/awardCriteria';

export interface AwardRoundRecord {
  id: string;
  year: string;
  status: 'draft' | 'open' | 'reviewing' | 'closed';
  start_date: string | null;
  end_date: string | null;
  welcome_message: string | null;
  regulation_link: string | null;
  eligibility_config: AwardEligibilityConfig;
  stage1_criteria_config: AwardCriteriaSection[] | null;
  is_active: boolean;
  submission_count?: number;
}

const STATUS_LABELS: Record<AwardRoundRecord['status'], string> = {
  draft: 'เตรียมเปิดรอบ',
  open: 'เปิดรับสมัคร',
  reviewing: 'อยู่ระหว่างตรวจประเมิน',
  closed: 'ปิดรอบประกาศผลแล้ว',
};

export function AwardRoundsPanel({
  activeYear,
  onRoundChanged,
  onOpenCriteriaEditor,
}: {
  activeYear: string;
  onRoundChanged: () => void;
  onOpenCriteriaEditor: () => void;
}) {
  const { toast } = useFeedback();
  const [rounds, setRounds] = useState<AwardRoundRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newYear, setNewYear] = useState(String((parseInt(activeYear, 10) || 2570) + 1));
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ status: 'open' as AwardRoundRecord['status'], start_date: '', end_date: '', welcome_message: '', regulation_link: '' });

  const apiCall = useCallback(async (method: 'GET' | 'POST', body?: Record<string, any>) => {
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch('/api/award/rounds', {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sess.session?.access_token || ''}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
    return json;
  }, []);

  const loadRounds = useCallback(async () => {
    setLoading(true);
    try {
      const json = await apiCall('GET');
      const list = (json.rounds || []) as AwardRoundRecord[];
      setRounds(list);
      const cur = list.find((r) => r.is_active) || list[0];
      if (cur && !selectedId) setSelectedId(cur.id);
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'โหลดรอบประกวดไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiCall, selectedId, toast]);

  useEffect(() => {
    loadRounds();
  }, [loadRounds]);

  const currentRound = rounds.find((r) => r.id === selectedId) || rounds.find((r) => r.is_active) || rounds[0];

  useEffect(() => {
    if (!currentRound) return;
    setForm({
      status: currentRound.status || 'open',
      start_date: currentRound.start_date ? String(currentRound.start_date).slice(0, 10) : '',
      end_date: currentRound.end_date ? String(currentRound.end_date).slice(0, 10) : '',
      welcome_message: currentRound.welcome_message || '',
      regulation_link: currentRound.regulation_link || '',
    });
  }, [currentRound]);

  const handleSaveRound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRound) return;
    setSaving(true);
    try {
      await apiCall('POST', { action: 'update_round', id: currentRound.id, ...form });
      toast(`บันทึกรอบประกวดปี ${currentRound.year} สำเร็จ`);
      await loadRounds();
      onRoundChanged();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateRound = async () => {
    const yr = newYear.replace(/\D/g, '').trim();
    if (yr.length !== 4) { toast('กรุณาระบุปี พ.ศ. 4 หลัก', 'error'); return; }
    setSaving(true);
    try {
      const json = await apiCall('POST', {
        action: 'create_round',
        year: yr,
        clone_from_year: currentRound?.year || activeYear,
      });
      toast(`สร้างรอบประกวดปี ${yr} โดยคัดลอกเกณฑ์จากปี ${currentRound?.year || activeYear} เรียบร้อยแล้ว`);
      setShowCreate(false);
      setSelectedId(json.round?.id || '');
      await loadRounds();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'สร้างรอบปีใหม่ไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleActivate = async (round: AwardRoundRecord) => {
    setSaving(true);
    try {
      await apiCall('POST', { action: 'activate_round', id: round.id });
      toast(`สลับรอบประกวดหลักเป็นปี ${round.year} เรียบร้อยแล้ว`);
      await loadRounds();
      onRoundChanged();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'สลับรอบไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">กำลังโหลดรอบประกวดรายปี...</div>;

  const elig = currentRound ? resolveAwardEligibility(currentRound.eligibility_config, currentRound.year) : null;
  const criteria = currentRound ? resolveAwardCriteria(currentRound.stage1_criteria_config) : [];
  const totalItems = criteria.reduce((s, sec) => s + sec.items.length, 0);
  const totalMax = criteria.reduce((s, sec) => s + sec.items.reduce((a, b) => a + b.maxScore, 0), 0);
  const cutoff = currentRound && elig ? resolveRegisteredCutoffDate(form.end_date, elig.min_registered_years, elig.registered_before_date) : null;
  const hasSubs = (currentRound?.submission_count || 0) > 0;

  return (
    <div className="space-y-4">
      {/* แถบเลือกรอบปีและสร้างรอบปีใหม่ */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {rounds.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedId(r.id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                  currentRound?.id === r.id ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>ปี {r.year}</span>
                {r.is_active && <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] text-white">รอบปัจจุบัน</span>}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setShowCreate((v) => !v)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
            <CopyPlus className="h-4 w-4" /><span>สร้างรอบปีใหม่ (คัดลอกเกณฑ์)</span>
          </button>
        </div>

        {showCreate && (
          <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
            <label className="space-y-1 text-xs font-bold text-slate-700">
              <span>ปีประกวดใหม่ (พ.ศ.)</span>
              <input type="text" maxLength={4} value={newYear} onChange={(e) => setNewYear(e.target.value.replace(/\D/g, ''))} className="w-32 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
            </label>
            <button type="button" disabled={saving} onClick={handleCreateRound} className="min-h-11 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
              คัดลอกเกณฑ์จากปี {currentRound?.year || activeYear} และสร้างรอบปี {newYear}
            </button>
          </div>
        )}
      </div>

      {currentRound && (
        <>
          <form onSubmit={handleSaveRound} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">ตั้งค่ารอบประกวดประจำปี {currentRound.year}</h3>
                <p className="text-xs text-slate-500">สถานะ: {STATUS_LABELS[currentRound.status]} • ใบสมัครในรอบนี้: {(currentRound.submission_count || 0).toLocaleString('th-TH')} ศูนย์</p>
              </div>
              {!currentRound.is_active && (
                <button type="button" disabled={saving} onClick={() => handleActivate(currentRound)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /><span>ตั้งปี {currentRound.year} เป็นรอบหลักปัจจุบัน</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="rd-st" className="block text-sm font-semibold text-slate-800">สถานะรอบประกวด</label>
                <select id="rd-st" value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as AwardRoundRecord['status'] }))} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base">
                  <option value="draft">เตรียมเปิดรอบ</option>
                  <option value="open">เปิดรับสมัคร</option>
                  <option value="reviewing">อยู่ระหว่างตรวจประเมิน</option>
                  <option value="closed">ปิดรอบประกาศผลแล้ว</option>
                </select>
              </div>
              <div className="space-y-1"><label htmlFor="rd-sd" className="block text-sm font-semibold text-slate-800">วันเปิดรับสมัคร</label><input id="rd-sd" type="date" required value={form.start_date} onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
              <div className="space-y-1"><label htmlFor="rd-ed" className="block text-sm font-semibold text-slate-800">วันปิดรับสมัคร</label><input id="rd-ed" type="date" required value={form.end_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
            </div>
            <div className="space-y-1"><label htmlFor="rd-msg" className="block text-sm font-semibold text-slate-800">ข้อความประกาศต้อนรับ</label><textarea id="rd-msg" rows={3} value={form.welcome_message} onChange={(e) => setForm((p) => ({ ...p, welcome_message: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>
            <div className="space-y-1"><label htmlFor="rd-lnk" className="block text-sm font-semibold text-slate-800">ลิงก์ดาวน์โหลดหลักเกณฑ์ / เอกสาร</label><input id="rd-lnk" type="url" value={form.regulation_link} onChange={(e) => setForm((p) => ({ ...p, regulation_link: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" /></div>

            <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>บันทึกข้อมูลรอบปี {currentRound.year}</span>
            </button>
          </form>

          {elig && (
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-indigo-950">
                  <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
                  <span>คุณสมบัติและตัวชี้วัดรอบปี {currentRound.year}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700">
                  ผลประเมินปี <strong>{elig.required_eval_year}</strong> ระดับ <strong>{elig.min_grade}</strong> ({elig.min_score}+ คะแนน) •{' '}
                  {cutoff ? <>ขึ้นทะเบียนไม่เกิน <strong>{formatThaiDate(cutoff, true)}</strong></> : 'ไม่จำกัดอายุศูนย์'} • เกณฑ์ผ่านขั้นที่ 1 <strong>{elig.stage1_pass_score} คะแนน</strong> • ขั้นที่ 1: <strong>{totalItems} ข้อ ({totalMax} คะแนน)</strong> • ขั้นที่ 2 Site Visit: <strong>4 ด้าน (100 คะแนน: 65–74 ชมเชย / 75–84 ดี / 85+ ดีเด่น)</strong>
                </p>
                {hasSubs && (
                  <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                    <Lock className="h-3.5 w-3.5" /> รอบปีนี้มีศูนย์ส่งใบสมัครแล้ว {(currentRound.submission_count || 0).toLocaleString('th-TH')} แห่ง ควรหลีกเลี่ยงการลบหรือเปลี่ยนคะแนนเต็มของข้อย่อย
                  </p>
                )}
              </div>
              {currentRound.is_active && (
                <button type="button" onClick={onOpenCriteriaEditor} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-indigo-700">
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>แก้ไขคุณสมบัติและตัวชี้วัด</span>
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
