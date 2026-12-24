'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarClock, CheckCircle2, Clock, Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { COMMITTEE_ROLE_OPTIONS, getRoleBucket, isExcludedFromQuota15 } from '@/config/centerStandards';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import type { CenterCommittee, MasterCenter, StagedNewCommitteeMember } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { useFeedback } from '@/components/ui/ToastProvider';
import { AmendmentNewMemberBox } from './AmendmentNewMemberBox';

interface Props {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  committees: CenterCommittee[];
  maxQuota?: number;
  userId: string;
  onSaved: () => Promise<void>;
}

interface ExtensionDraftRow {
  id: string;
  fullName: string;
  origRole: string;
  origStatus: 'active' | 'expired';
  role: string;
  status: 'active' | 'expired';
}

function addYearsIso(startIso: string, years: number): string {
  const parts = startIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const d = new Date(Date.UTC(parts[0] + years, parts[1] - 1, parts[2] - 1));
  return d.toISOString().slice(0, 10);
}

export function CommitteeExtensionModal({ open, onClose, center, committees, maxQuota = 15, userId, onSaved }: Props) {
  const { toast } = useFeedback();
  const todayIso = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = useState<'queue' | 'immediate'>('queue');
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [signedDate, setSignedDate] = useState(todayIso);
  const [termStartDate, setTermStartDate] = useState(todayIso);
  const [termEndDate, setTermEndDate] = useState(() => addYearsIso(todayIso, 3));
  const [termYearsPreset, setTermYearsPreset] = useState<number>(3);
  const [unlockEndDate, setUnlockEndDate] = useState(false);
  const [reason, setReason] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [drafts, setDrafts] = useState<ExtensionDraftRow[]>([]);
  const [newMembers, setNewMembers] = useState<StagedNewCommitteeMember[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const now = new Date().toISOString().slice(0, 10);
    const staged = center.pending_extension_data;
    const stagedChangeMap = new Map((staged?.changes || []).map((c) => [c.id, c]));
    setErrorMsg('');
    setMode('queue');
    setOrderNo('');
    setOrderYear(String(new Date().getFullYear() + 543));
    setSignedDate(now);
    setTermStartDate(now);
    setTermYearsPreset(3);
    setTermEndDate(addYearsIso(now, 3));
    setUnlockEndDate(false);
    setReason(staged?.reason || '');
    setPdfUrl('');
    setNewMembers(staged?.new_members ? [...staged.new_members] : []);
    setDrafts(
      committees.map((cm) => {
        const st: 'active' | 'expired' = cm.term_status === 'expired' ? 'expired' : 'active';
        const prev = stagedChangeMap.get(cm.id);
        return {
          id: cm.id,
          fullName: `${cm.title || ''}${cm.first_name} ${cm.last_name}`.trim(),
          origRole: cm.committee_role,
          origStatus: st,
          role: prev ? prev.committee_role : cm.committee_role,
          status: prev ? prev.term_status : st,
        };
      })
    );
    fetchRegistrySettings()
      .then((cfg) => {
        const yrs = cfg.default_term_years || 3;
        setTermYearsPreset(yrs);
        setTermEndDate(addYearsIso(now, yrs));
      })
      .catch(() => {});
  }, [open, committees, center.pending_extension_data]);

  const previewStats = useMemo(() => {
    const activeRoles = [
      ...drafts.filter((d) => !isExcludedFromQuota15(d.role, d.status)).map((d) => d.role),
      ...newMembers.filter((nm) => !isExcludedFromQuota15(nm.committee_role, 'active')).map((nm) => nm.committee_role),
    ];
    const totalActiveAll = drafts.filter((d) => d.status === 'active').length + newMembers.length;
    const buckets = new Set(activeRoles.map((r) => getRoleBucket(r)));
    const missing: string[] = [];
    if (!buckets.has('president')) missing.push('ประธาน');
    if (!buckets.has('vice')) missing.push('รองประธาน');
    if (!buckets.has('treasurer')) missing.push('เหรัญญิก');
    if (!buckets.has('secretary')) missing.push('เลขานุการ');
    if (!buckets.has('member')) missing.push('คณะทำงาน');
    return { activeCount: activeRoles.length, totalActiveAll, overQuota: activeRoles.length > maxQuota, missing };
  }, [drafts, newMembers, maxQuota]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (previewStats.totalActiveAll === 0) {
      setErrorMsg('ต้องมีคณะทำงานที่ได้รับการต่อวาระหรือแต่งตั้งใหม่อย่างน้อย 1 คน');
      return;
    }
    if (previewStats.overQuota) {
      setErrorMsg(`จำนวนคณะทำงานเกินโควตา ${maxQuota.toLocaleString('th-TH')} คน (ไม่นับที่ปรึกษา)`);
      return;
    }

    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token || '';
      const changesPayload = drafts.map((d) => ({
        id: d.id,
        full_name: d.fullName,
        orig_role: d.origRole,
        orig_status: d.origStatus,
        committee_role: d.role,
        term_status: d.status,
      }));

      const stageRes = await fetch('/api/staff-centers/batch-extension', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'stage',
          centerId: center.id,
          reason,
          changes: changesPayload,
          newMembers,
        }),
      });
      const stageJson = await stageRes.json();
      if (!stageRes.ok) { setErrorMsg(stageJson.error || 'บันทึกคัดกรองรายชื่อต่อวาระไม่สำเร็จ'); return; }

      if (mode === 'immediate') {
        const commitRes = await fetch('/api/staff-centers/batch-extension', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            action: 'commit_batch',
            centerIds: [center.id],
            orderNo: orderNo.trim(),
            orderYear: orderYear.trim(),
            signedDate,
            termStartDate,
            termEndDate,
            pdfUrl,
          }),
        });
        const commitJson = await commitRes.json();
        if (!commitRes.ok) { setErrorMsg(commitJson.error || 'บันทึกคำสั่งต่อวาระไม่สำเร็จ'); return; }
        toast(commitJson.summary || `บันทึกคำสั่งต่อวาระที่ ${orderNo}/${orderYear} เรียบร้อยแล้ว`);
      } else {
        toast('บันทึกผลการคัดกรองเข้า "คิวรอคำสั่งต่อวาระเป็นชุด" เรียบร้อยแล้ว');
      }

      await onSaved();
      onClose();
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="คัดกรองรายชื่อและขอต่อวาระคณะทำงาน"
      subtitle={`${center.name} (${center.center_code}) • ปรับตำแหน่ง คัดคนพ้นวาระ หรือเพิ่มคนใหม่ทดแทนก่อนออกคำสั่งต่อวาระ`}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button type="button" onClick={() => setMode('queue')} className={`rounded-xl border p-3 text-left text-xs transition ${mode === 'queue' ? 'border-emerald-500 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-500' : 'border-slate-200 bg-white text-slate-700'}`}>
            <p className="font-bold">1. พักเข้าคิวรอคำสั่งต่อวาระเป็นชุด (แนะนำ)</p>
            <p className="mt-0.5 text-[11px] opacity-80">คัดกรองรายชื่อเสร็จแล้วส่งรวมกับศูนย์อื่น เพื่อจัดชุดกรอกเลขคำสั่งครั้งเดียว</p>
          </button>
          <button type="button" onClick={() => setMode('immediate')} className={`rounded-xl border p-3 text-left text-xs transition ${mode === 'immediate' ? 'border-blue-500 bg-blue-50 text-blue-950 ring-1 ring-blue-500' : 'border-slate-200 bg-white text-slate-700'}`}>
            <p className="font-bold">2. มีเลขคำสั่งต่อวาระแล้ว บันทึกทันที</p>
            <p className="mt-0.5 text-[11px] opacity-80">กรอกเลขคำสั่งและกำหนดวันเริ่ม–ครบวาระใหม่ให้ศูนย์นี้ทันที</p>
          </button>
        </div>

        {mode === 'immediate' && (
          <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="ex-no" className="block text-xs font-semibold text-slate-800">เลขที่คำสั่งต่อวาระ <span className="text-red-600">*</span></label>
                <input id="ex-no" required placeholder="เช่น 157 หรือ 157/2569" value={orderNo} onChange={(e) => { const v = e.target.value; const m = v.match(/^([^/]+)\/(25\d{2})$/); if (m) { setOrderNo(m[1].trim()); setOrderYear(m[2]); } else setOrderNo(v); }} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ex-yr" className="block text-xs font-semibold text-slate-800">ปี พ.ศ. <span className="text-red-600">*</span></label>
                <input id="ex-yr" required inputMode="numeric" maxLength={4} value={orderYear} onFocus={(e) => e.target.select()} onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base" />
              </div>
              <div className="space-y-1">
                <label htmlFor="ex-signed" className="block text-xs font-semibold text-slate-800">วันที่ลงนาม <span className="text-red-600">*</span></label>
                <input id="ex-signed" type="date" required value={signedDate} onChange={(e) => { setSignedDate(e.target.value); setTermStartDate(e.target.value); if (!unlockEndDate) setTermEndDate(addYearsIso(e.target.value, termYearsPreset)); }} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="ex-start" className="block text-xs font-semibold text-slate-800"><CalendarClock className="mr-1 inline h-3.5 w-3.5 text-blue-700" />วันเริ่มวาระใหม่ ({termYearsPreset} ปี)</label>
                <input id="ex-start" type="date" required value={termStartDate} onChange={(e) => { setTermStartDate(e.target.value); if (!unlockEndDate) setTermEndDate(addYearsIso(e.target.value, termYearsPreset)); }} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="ex-end" className="font-semibold text-slate-800">วันครบวาระ</label>
                  <button type="button" onClick={() => { const next = !unlockEndDate; setUnlockEndDate(next); if (!next && termStartDate) setTermEndDate(addYearsIso(termStartDate, termYearsPreset)); }} className="font-bold text-blue-700 hover:underline">{unlockEndDate ? 'คำนวณอัตโนมัติ' : 'กำหนดเอง'}</button>
                </div>
                <input id="ex-end" type="date" required readOnly={!unlockEndDate} value={termEndDate} onChange={(e) => setTermEndDate(e.target.value)} className={`min-h-10 w-full rounded-xl border px-3 py-1.5 text-base ${!unlockEndDate ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-300 bg-white'}`} />
              </div>
            </div>
            <HybridFileField label="แนบไฟล์คำสั่งต่อวาระ (PDF / ลิงก์)" value={pdfUrl} onChange={setPdfUrl} folderPrefix="staff_center_orders" userId={userId} compact />
          </div>
        )}

        <div className="space-y-1">
          <label htmlFor="ex-reason" className="block text-xs font-semibold text-slate-800">หมายเหตุการต่อวาระ (ถ้ามี)</label>
          <input id="ex-reason" placeholder="เช่น ต่อวาระครบ 3 ปี เปลี่ยนประธาน 1 คน และแต่งตั้งเพิ่ม 2 คน" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-10 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </div>

        <AmendmentNewMemberBox
          newMembers={newMembers}
          defaultLocation={{ province: center.province, district: center.district, subdistrict: center.subdistrict, postcode: center.postcode }}
          headingLabel="เพิ่มคณะทำงานคนใหม่ / ทดแทนผู้พ้นวาระในรอบต่อวาระนี้"
          onChange={setNewMembers}
        />

        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${previewStats.overQuota || previewStats.missing.length > 0 ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            โควตาวาระใหม่: {previewStats.activeCount.toLocaleString('th-TH')} / {maxQuota.toLocaleString('th-TH')} คน (รวมแต่งตั้งใหม่ {newMembers.length.toLocaleString('th-TH')} คน)
          </span>
          <span>{previewStats.missing.length === 0 ? 'องค์ประกอบครบ 5 ตำแหน่ง' : `วาระใหม่จะขาด: ${previewStats.missing.join(', ')}`}</span>
        </div>

        <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          {drafts.map((d) => {
            const changed = d.role !== d.origRole || d.status !== d.origStatus;
            return (
              <div key={d.id} className={`flex flex-col gap-2 rounded-xl border p-2.5 sm:flex-row sm:items-center sm:justify-between ${changed ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-white'}`}>
                <span className="min-w-0 truncate text-xs font-bold text-slate-900">{d.fullName}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label={`ตำแหน่งวาระใหม่ของ ${d.fullName}`} value={d.role} onChange={(e) => setDrafts((prev) => prev.map((x) => (x.id === d.id ? { ...x, role: e.target.value } : x)))} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold">
                    {COMMITTEE_ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                    {!COMMITTEE_ROLE_OPTIONS.includes(d.role as any) && <option value={d.role}>{d.role}</option>}
                  </select>
                  <select aria-label={`สถานะต่อวาระของ ${d.fullName}`} value={d.status} onChange={(e) => setDrafts((prev) => prev.map((x) => (x.id === d.id ? { ...x, status: e.target.value as 'active' | 'expired' } : x)))} className={`min-h-9 rounded-lg border px-2.5 py-1 text-xs font-bold ${d.status === 'expired' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}>
                    <option value="active">ต่อวาระ (ดำรงตำแหน่ง)</option>
                    <option value="expired">ไม่ต่อวาระ / พ้นวาระ</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving || previewStats.totalActiveAll === 0 || previewStats.overQuota} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === 'queue' ? <Clock className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            <span>{mode === 'queue' ? `ส่งเข้าคิวต่อวาระ (${previewStats.totalActiveAll.toLocaleString('th-TH')} คน)` : `บันทึกคำสั่งต่อวาระทันที (${previewStats.totalActiveAll.toLocaleString('th-TH')} คน)`}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
