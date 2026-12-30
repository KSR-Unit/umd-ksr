'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, Copy, Gavel, KeyRound, Loader2, MapPin, ShieldOff, Trash2, UserPlus, Users, Video, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiDate } from '@/utils/formatters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { AWARD_CRITERIA_SECTIONS, type AwardCriteriaSection } from '@/config/awardCriteria';
import { AwardStage1MeetingTab } from './AwardStage1MeetingTab';

interface AssessorRow {
  id: string;
  round_year: string;
  full_name: string;
  organization: string | null;
  phone: string | null;
  email: string | null;
  invite_token: string;
  expires_at: string;
  status: 'active' | 'revoked';
  assigned_count: number;
  submitted_count: number;
}

export function AwardAssessorsTab({
  targetYear,
  stage1Criteria = AWARD_CRITERIA_SECTIONS,
  passScore = 65,
  locked = false,
  onRefreshSubmissions,
}: {
  targetYear: string;
  stage1Criteria?: AwardCriteriaSection[];
  passScore?: number;
  locked?: boolean;
  onRefreshSubmissions?: () => void;
}) {
  const { toast, confirm } = useFeedback();
  const [innerTab, setInnerTab] = useState<'meeting_stage1' | 'registry' | 'stage1_doc' | 'stage2_site_visit'>('meeting_stage1');
  const [assessors, setAssessors] = useState<AssessorRow[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newForm, setNewForm] = useState({ full_name: '', organization: '', phone: '', email: '', ttl_days: 90 });
  const [pinModal, setPinModal] = useState<{ fullName: string; inviteUrl: string; pin: string; expiresAt: string } | null>(null);
  const [visitMode, setVisitMode] = useState<'online' | 'onsite'>('online');
  const [visitDate, setVisitDate] = useState('');
  const [selAssessors, setSelAssessors] = useState<Record<string, boolean>>({});
  const [selSubs, setSelSubs] = useState<Record<string, boolean>>({});

  const authFetch = useCallback(async (url: string, method: 'GET' | 'POST' = 'GET', body?: Record<string, any>) => {
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
    return json;
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [aJson, bJson] = await Promise.all([
        authFetch(`/api/award/assessors?year=${encodeURIComponent(targetYear)}`),
        authFetch(`/api/award/assignments?year=${encodeURIComponent(targetYear)}`),
      ]);
      setAssessors(aJson.assessors || []);
      setSubmissions((bJson.submissions || []).filter((s: any) => s.status === 'Submitted'));
      setAssignments(bJson.assignments || []);
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'โหลดข้อมูลอนุกรรมการไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [authFetch, targetYear, toast]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleCreateAssessor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.full_name.trim()) return;
    setSaving(true);
    try {
      const json = await authFetch('/api/award/assessors', 'POST', { action: 'create', round_year: targetYear, ...newForm });
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setPinModal({ fullName: json.assessor.full_name, inviteUrl: `${origin}${json.invitePath}`, pin: json.plainPin, expiresAt: json.assessor.expires_at });
      setNewForm({ full_name: '', organization: '', phone: '', email: '', ttl_days: 90 });
      await loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'เพิ่มอนุกรรมการไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPin = async (a: AssessorRow) => {
    setSaving(true);
    try {
      const json = await authFetch('/api/award/assessors', 'POST', { action: 'reset_pin', id: a.id, ttl_days: 90 });
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setPinModal({ fullName: a.full_name, inviteUrl: `${origin}${json.invitePath}`, pin: json.plainPin, expiresAt: json.assessor.expires_at });
      await loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ออกรหัสใหม่ไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (a: AssessorRow) => {
    const next = a.status === 'active' ? 'revoked' : 'active';
    try {
      await authFetch('/api/award/assessors', 'POST', { action: 'toggle_status', id: a.id, status: next });
      toast(next === 'revoked' ? `ระงับลิงก์ของ ${a.full_name} แล้ว` : `เปิดใช้งานลิงก์ของ ${a.full_name} แล้ว`);
      loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ', 'error');
    }
  };

  const handleDelete = async (a: AssessorRow) => {
    const ok = await confirm({ title: 'ลบรายชื่ออนุกรรมการ', message: `ยืนยันลบ "${a.full_name}" ออกจากรอบปี ${targetYear}?`, confirmLabel: 'ลบ' });
    if (!ok) return;
    try {
      await authFetch('/api/award/assessors', 'POST', { action: 'delete', id: a.id });
      toast('ลบรายชื่ออนุกรรมการเรียบร้อยแล้ว');
      loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ลบไม่สำเร็จ', 'error');
    }
  };

  const handleUnassign = async (assignmentId: string) => {
    try {
      await authFetch('/api/award/assignments', 'POST', { action: 'unassign', assignment_id: assignmentId });
      toast('ยกเลิกการมอบหมายแล้ว');
      loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ยกเลิกไม่สำเร็จ', 'error');
    }
  };

  const handleBulkAssign = async (stage: 'stage1_doc' | 'stage2_site_visit') => {
    const assessor_ids = Object.keys(selAssessors).filter((k) => selAssessors[k]);
    const assessment_ids = Object.keys(selSubs).filter((k) => selSubs[k]);
    if (assessor_ids.length === 0 || assessment_ids.length === 0) {
      toast('กรุณาเลือกคณะอนุกรรมการและศูนย์อย่างน้อยอย่างละ 1 รายการ', 'error');
      return;
    }
    setSaving(true);
    try {
      const json = await authFetch('/api/award/assignments', 'POST', {
        action: 'assign',
        round_year: targetYear,
        stage,
        visit_mode: stage === 'stage2_site_visit' ? visitMode : null,
        visit_date: stage === 'stage2_site_visit' ? visitDate || null : null,
        assessor_ids,
        assessment_ids,
      });
      toast(`มอบหมายงานตรวจเรียบร้อย (${json.count} รายการ)`);
      setSelSubs({});
      await loadAll();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'มอบหมายไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyInviteMessage = (info: { fullName: string; inviteUrl: string; pin: string; expiresAt: string }) => {
    const text = `เรียน ${info.fullName}\nขอส่งลิงก์สำหรับตรวจประเมินองค์กรต้นแบบด้านสิทธิมนุษยชน ประจำปี ${targetYear}\nลิงก์เข้าตรวจ: ${info.inviteUrl}\nรหัสผ่าน 6 หลัก: ${info.pin}\n(ใช้งานได้ถึงวันที่ ${formatThaiDate(info.expiresAt, true)})`;
    navigator.clipboard.writeText(text);
    toast('คัดลอกข้อความลิงก์และรหัส 6 หลักแล้ว พร้อมส่งทาง Line หรืออีเมล');
  };

  const activeAssessors = assessors.filter((a) => a.status === 'active');
  const assessorNameMap = new Map(assessors.map((a) => [a.id, a.full_name]));
  const stage1Subs = submissions;
  const stage2Subs = submissions.filter((s) => s.stage1_passed === true);

  const renderAssignmentWorkspace = (stage: 'stage1_doc' | 'stage2_site_visit') => {
    const isS2 = stage === 'stage2_site_visit';
    const list = isS2 ? stage2Subs : stage1Subs;
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 px-4 py-3 text-xs text-indigo-950">
          {isS2
            ? 'ขั้นที่ 2 ตรวจผลงานเชิงประจักษ์ (Site Visit Review 4 ด้าน 100 คะแนน): แสดงเฉพาะศูนย์ที่ผ่านเกณฑ์ขั้นที่ 1 แล้ว — เลือกรูปแบบ Online หรือ Onsite พร้อมวันนัดหมายและมอบหมายอนุกรรมการ'
            : 'ขั้นที่ 1 ส่งตรวจล่วงหน้าผ่านลิงก์ /assessor (ทางเลือกก่อนประชุม): อนุกรรมการสามารถเปิดดูผลกลั่นกรองของเจ้าหน้าที่และกด “เห็นด้วย / เห็นต่าง” ล่วงหน้า โดยข้อที่เห็นต่างจะเด้งแจ้งเตือนอัตโนมัติในแท็บ “5.1 ห้องประชุมลงมติขั้นที่ 1”'}
        </div>

        {!locked && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <span className="text-sm font-bold text-slate-900">มอบหมายศูนย์ให้คณะอนุกรรมการ ({isS2 ? 'ขั้นที่ 2 Site Visit' : 'ขั้นที่ 1 เกณฑ์เอกสาร'})</span>
              {isS2 && (
                <div className="flex flex-wrap gap-2">
                  <select value={visitMode} onChange={(e) => setVisitMode(e.target.value as any)} className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold">
                    <option value="online">รูปแบบ Online</option>
                    <option value="onsite">รูปแบบ Onsite ณ ศูนย์</option>
                  </select>
                  <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs" />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-700">1. เลือกอนุกรรมการ ({Object.values(selAssessors).filter(Boolean).length} ท่าน)</p>
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                  {activeAssessors.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">กรุณาเพิ่มรายชื่อในแท็บ “5.2 ทะเบียนอนุกรรมการ” ก่อน</p>
                  ) : activeAssessors.map((a) => (
                    <label key={a.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50">
                      <input type="checkbox" checked={Boolean(selAssessors[a.id])} onChange={() => setSelAssessors((p) => ({ ...p, [a.id]: !p[a.id] }))} className="h-4 w-4 rounded" />
                      <span className="font-semibold text-slate-900">{a.full_name}</span>
                      <span className="truncate text-slate-500">({a.organization || '-'})</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-700">2. เลือกศูนย์ ({Object.values(selSubs).filter(Boolean).length}/{list.length} ศูนย์)</p>
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                  {list.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      {isS2 ? 'ยังไม่มีศูนย์ที่ผ่านเกณฑ์ขั้นที่ 1 (65+ คะแนน)' : 'ยังไม่มีศูนย์ที่ส่งใบสมัครเข้ามา'}
                    </p>
                  ) : list.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50">
                      <div className="flex items-center gap-2">
                        <input type="checkbox" checked={Boolean(selSubs[s.id])} onChange={() => setSelSubs((p) => ({ ...p, [s.id]: !p[s.id] }))} className="h-4 w-4 rounded" />
                        <span className="font-bold text-slate-900">{s.unit_code}</span>
                        <span className="truncate text-slate-600">{s.center_name}</span>
                      </div>
                      <span className="shrink-0 text-[11px] font-bold text-blue-700">
                        {isS2 ? `ขั้น1: ${s.stage1_avg_score ?? '-'}` : `ตนเอง: ${s.total_score ?? 0}`}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="button" disabled={saving} onClick={() => handleBulkAssign(stage)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>ยืนยันมอบหมาย ({isS2 ? 'ขั้นที่ 2' : 'ขั้นที่ 1'})</span>
              </button>
            </div>
          </div>
        )}

        {/* รายการติดตามความคืบหน้าการมอบหมายในขั้นนี้ */}
        <div className="space-y-2.5">
          {list.map((s) => {
            const subAssigns = assignments.filter((a) => a.assessment_id === s.id && a.stage === stage);
            return (
              <div key={s.id} className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-bold text-slate-900">[{s.unit_code}] {s.center_name}</span>
                    <span className="ml-2 text-slate-500">• มอบหมายแล้ว {subAssigns.length} ท่าน</span>
                  </div>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-bold text-blue-800">
                    {isS2
                      ? (s.stage2_avg_score !== null ? `เฉลี่ยขั้นที่ 2: ${s.stage2_avg_score}/100` : 'รอผล Site Visit')
                      : (s.stage1_avg_score !== null ? `เฉลี่ยขั้นที่ 1: ${s.stage1_avg_score}/100` : 'รอผลตรวจเอกสาร')}
                  </span>
                </div>
                {subAssigns.length === 0 ? (
                  <p className="text-slate-400">ยังไม่ได้มอบหมายอนุกรรมการ</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {subAssigns.map((a) => (
                      <span key={a.id} className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-semibold ${a.status === 'submitted' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
                        <span>{assessorNameMap.get(a.assessor_id) || 'อนุกรรมการ'}</span>
                        {a.visit_mode && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-indigo-700">
                            {a.visit_mode === 'online' ? <Video className="h-3 w-3" /> : <MapPin className="h-3 w-3" />}
                            {a.visit_mode === 'online' ? 'Online' : 'Onsite'}
                          </span>
                        )}
                        <span className="text-[10px]">({a.status === 'submitted' ? 'ส่งแล้ว' : a.status === 'in_progress' ? 'กำลังตรวจ' : 'รอตรวจ'})</span>
                        {!locked && a.status !== 'submitted' && (
                          <button type="button" title="ยกเลิกมอบหมาย" onClick={() => handleUnassign(a.id)} className="text-rose-600 hover:text-rose-800">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setInnerTab('meeting_stage1')} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${innerTab === 'meeting_stage1' ? 'bg-indigo-600 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
          <Gavel className="h-4 w-4" /><span>5.1 ห้องประชุมลงมติขั้นที่ 1 ({stage1Subs.length.toLocaleString('th-TH')} ศูนย์)</span>
        </button>
        <button type="button" onClick={() => setInnerTab('registry')} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${innerTab === 'registry' ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
          <Users className="h-4 w-4" /><span>5.2 ทะเบียนอนุกรรมการ ({assessors.length.toLocaleString('th-TH')} ท่าน)</span>
        </button>
        <button type="button" onClick={() => { setInnerTab('stage1_doc'); setSelSubs({}); }} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${innerTab === 'stage1_doc' ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
          <ClipboardList className="h-4 w-4" /><span>5.3 ส่งตรวจล่วงหน้าขั้นที่ 1</span>
        </button>
        <button type="button" onClick={() => { setInnerTab('stage2_site_visit'); setSelSubs({}); }} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold ${innerTab === 'stage2_site_visit' ? 'bg-emerald-600 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
          <MapPin className="h-4 w-4" /><span>5.4 ขั้นที่ 2: Site Visit Review ({stage2Subs.length.toLocaleString('th-TH')} ศูนย์ผ่านขั้น 1)</span>
        </button>
      </div>

      {innerTab === 'meeting_stage1' && (
        <AwardStage1MeetingTab
          targetYear={targetYear}
          criteriaSections={stage1Criteria}
          passScore={passScore}
          locked={locked}
          onResolvedChange={() => {
            loadAll();
            onRefreshSubmissions?.();
          }}
        />
      )}

      {innerTab === 'registry' && (
        <div className="space-y-4">
          {!locked && (
            <form onSubmit={handleCreateAssessor} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <UserPlus className="h-4 w-4 text-blue-600" />
                <span>เพิ่มคณะอนุกรรมการปี {targetYear} (สร้างลิงก์เฉพาะ /assessor + รหัสผ่าน 6 หลักอัตโนมัติ)</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <input type="text" required placeholder="คำนำหน้า ชื่อ-สกุล *" value={newForm.full_name} onChange={(e) => setNewForm((p) => ({ ...p, full_name: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm" />
                <input type="text" placeholder="ตำแหน่ง / หน่วยงาน" value={newForm.organization} onChange={(e) => setNewForm((p) => ({ ...p, organization: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm" />
                <input type="tel" inputMode="tel" maxLength={10} pattern="0[0-9]{9}" placeholder="เช่น 0812345678" value={newForm.phone} onChange={(e) => setNewForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm" />
                <input type="email" placeholder="อีเมล (ถ้ามี)" value={newForm.email} onChange={(e) => setNewForm((p) => ({ ...p, email: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-base sm:text-sm" />
                <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                  <span>เพิ่มและออกลิงก์</span>
                </button>
              </div>
            </form>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            {loading ? (
              <p className="py-6 text-center text-sm text-slate-500">กำลังโหลด...</p>
            ) : assessors.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">ยังไม่มีรายชื่อคณะอนุกรรมการในรอบปี {targetYear}</p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {assessors.map((a) => (
                  <div key={a.id} className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{a.full_name}</p>
                        <p className="text-slate-600">{a.organization || '-'} {a.phone ? `• โทร. ${a.phone}` : ''}</p>
                        <p className="mt-1 text-[11px] text-slate-500">ตรวจแล้ว {a.submitted_count}/{a.assigned_count} รายการ • หมดอายุ {formatThaiDate(a.expires_at, true)}</p>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-bold ${a.status === 'active' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
                        {a.status === 'active' ? 'ใช้งานได้' : 'ระงับแล้ว'}
                      </span>
                    </div>
                    {!locked && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2">
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => handleResetPin(a)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100">
                            <KeyRound className="h-3.5 w-3.5" /><span>ออกรหัส 6 หลักใหม่</span>
                          </button>
                          <button type="button" onClick={() => handleToggleStatus(a)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100">
                            <ShieldOff className="h-3.5 w-3.5" /><span>{a.status === 'active' ? 'ระงับลิงก์' : 'เปิดคืน'}</span>
                          </button>
                        </div>
                        <button type="button" title="ลบอนุกรรมการ" aria-label="ลบอนุกรรมการ" onClick={() => handleDelete(a)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {innerTab === 'stage1_doc' && renderAssignmentWorkspace('stage1_doc')}
      {innerTab === 'stage2_site_visit' && renderAssignmentWorkspace('stage2_site_visit')}

      {pinModal && (
        <ModalDialog open={Boolean(pinModal)} onClose={() => setPinModal(null)} title="ลิงก์และรหัสผ่าน 6 หลักสำหรับคณะอนุกรรมการ" maxWidthClass="max-w-lg">
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              กรุณาคัดลอกข้อความด้านล่างส่งให้ <strong>{pinModal.fullName}</strong> ทันที ระบบจะไม่แสดงรหัส 6 หลักนี้ซ้ำอีก
            </div>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <p className="text-xs font-bold text-slate-600">ลิงก์เข้าตรวจประเมิน:</p>
              <p className="break-all font-mono text-xs text-blue-700">{pinModal.inviteUrl}</p>
              <p className="pt-2 text-xs font-bold text-slate-600">รหัสผ่าน 6 หลักประจำรอบ:</p>
              <p className="font-mono text-3xl font-extrabold tracking-widest text-slate-900">{pinModal.pin}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPinModal(null)} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ปิด</button>
              <button type="button" onClick={() => copyInviteMessage(pinModal)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700">
                <Copy className="h-4 w-4" /><span>คัดลอกข้อความส่ง Line / อีเมล</span>
              </button>
            </div>
          </div>
        </ModalDialog>
      )}
    </div>
  );
}
