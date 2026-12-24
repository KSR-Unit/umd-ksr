'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { COMMITTEE_ROLE_OPTIONS, getRoleBucket, isExcludedFromQuota15 } from '@/config/centerStandards';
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
  maxQuota: number;
  userId: string;
  onSaved: () => Promise<void>;
}

interface DraftRow {
  id: string;
  fullName: string;
  origRole: string;
  origStatus: 'active' | 'expired';
  role: string;
  status: 'active' | 'expired';
}

export function CommitteeAmendmentModal({ open, onClose, center, committees, maxQuota, userId, onSaved }: Props) {
  const { toast } = useFeedback();
  const [mode, setMode] = useState<'queue' | 'immediate'>('queue');
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [signedDate, setSignedDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [newMembers, setNewMembers] = useState<StagedNewCommitteeMember[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const staged = center.pending_amendment_data;
    const stagedMap = new Map((staged?.changes || []).map((c) => [c.id, c]));
    setErrorMsg('');
    setMode('queue');
    setOrderNo('');
    setOrderYear(String(new Date().getFullYear() + 543));
    setSignedDate(new Date().toISOString().slice(0, 10));
    setReason(staged?.reason || '');
    setPdfUrl('');
    setNewMembers(staged?.new_members ? [...staged.new_members] : []);
    setDrafts(
      committees.map((cm) => {
        const st: 'active' | 'expired' = cm.term_status === 'expired' ? 'expired' : 'active';
        const prevCh = stagedMap.get(cm.id);
        return {
          id: cm.id,
          fullName: `${cm.title || ''}${cm.first_name} ${cm.last_name}`.trim(),
          origRole: cm.committee_role,
          origStatus: st,
          role: prevCh ? prevCh.committee_role : cm.committee_role,
          status: prevCh ? prevCh.term_status : st,
        };
      })
    );
  }, [open, committees, center.pending_amendment_data]);

  const modifiedRows = useMemo(
    () => drafts.filter((d) => d.role !== d.origRole || d.status !== d.origStatus),
    [drafts]
  );

  const previewStats = useMemo(() => {
    const activeRoles = [
      ...drafts.filter((d) => !isExcludedFromQuota15(d.role, d.status)).map((d) => d.role),
      ...newMembers.filter((nm) => !isExcludedFromQuota15(nm.committee_role, 'active')).map((nm) => nm.committee_role),
    ];
    const buckets = new Set(activeRoles.map((r) => getRoleBucket(r)));
    const missing: string[] = [];
    if (!buckets.has('president')) missing.push('ประธาน');
    if (!buckets.has('vice')) missing.push('รองประธาน');
    if (!buckets.has('treasurer')) missing.push('เหรัญญิก');
    if (!buckets.has('secretary')) missing.push('เลขานุการ');
    if (!buckets.has('member')) missing.push('คณะทำงาน');
    return { activeCount: activeRoles.length, overQuota: activeRoles.length > maxQuota, missing };
  }, [drafts, newMembers, maxQuota]);

  const totalChangeCount = modifiedRows.length + newMembers.length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (totalChangeCount === 0) {
      setErrorMsg('กรุณาปรับเปลี่ยนรายชื่อเดิม หรือเพิ่มรายชื่อคนใหม่อย่างน้อย 1 รายการ');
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
      const changesPayload = modifiedRows.map((d) => ({
        id: d.id,
        full_name: d.fullName,
        orig_role: d.origRole,
        orig_status: d.origStatus,
        committee_role: d.role,
        term_status: d.status,
      }));

      // บันทึกเข้าคิวรอคำสั่งก่อนเสมอ แล้วหากเลือกโหมดมีเลขคำสั่งแล้วจึง commit ทันที
      const stageRes = await fetch('/api/staff-centers/batch-amendment', {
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
      if (!stageRes.ok) {
        setErrorMsg(stageJson.error || 'บันทึกคำขอเข้าคิวไม่สำเร็จ');
        return;
      }

      if (mode === 'immediate') {
        const commitRes = await fetch('/api/staff-centers/batch-amendment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            action: 'commit_batch',
            centerIds: [center.id],
            orderNo: orderNo.trim(),
            orderYear: orderYear.trim(),
            signedDate,
            pdfUrl,
          }),
        });
        const commitJson = await commitRes.json();
        if (!commitRes.ok) {
          setErrorMsg(commitJson.error || 'บันทึกเลขคำสั่งไม่สำเร็จ');
          return;
        }
        toast(`บันทึกคำสั่งแก้ไขคณะทำงานที่ ${orderNo}/${orderYear} เรียบร้อยแล้ว`);
      } else {
        toast('พักคำขอไว้ใน "คิวรอคำสั่งแก้ไขคณะทำงาน" แล้ว (รวบรวมหลายศูนย์ไปกรอกเลขคำสั่งครั้งเดียวได้)');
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
      title="คำร้องขอแก้ไข / เปลี่ยนแปลงคณะทำงานศูนย์"
      subtitle={`${center.name} (${center.center_code}) • เตรียมข้อมูลเข้าคิวเพื่อออกคำสั่งรวมหลายศูนย์ในครั้งเดียว`}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${mode === 'queue' ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500' : 'border-slate-200 bg-white'}`}>
            <input type="radio" name="amend-mode" checked={mode === 'queue'} onChange={() => setMode('queue')} className="mt-0.5 h-4 w-4" />
            <div>
              <p className="font-bold text-slate-900">1. ส่งเข้าคิวรอกรอกคำสั่งรวมเป็นชุด (แนะนำ)</p>
              <p className="mt-0.5 text-[11px] text-slate-600">ยังไม่ต้องกรอกเลขคำสั่งตอนนี้ รวบรวมหลายศูนย์แล้วกรอกเลขคำสั่งแก้ไขครั้งเดียว</p>
            </div>
          </label>
          <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${mode === 'immediate' ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500' : 'border-slate-200 bg-white'}`}>
            <input type="radio" name="amend-mode" checked={mode === 'immediate'} onChange={() => setMode('immediate')} className="mt-0.5 h-4 w-4" />
            <div>
              <p className="font-bold text-slate-900">2. มีเลขคำสั่งลงนามแล้ว (บันทึกทันที)</p>
              <p className="mt-0.5 text-[11px] text-slate-600">ใช้กรณีมีคำสั่งแก้ไขเฉพาะศูนย์นี้ที่ลงนามเรียบร้อยแล้ว</p>
            </div>
          </label>
        </div>

        {mode === 'immediate' && (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="am-ordno" className="block text-xs font-semibold text-slate-800">เลขที่คำสั่งแก้ไข <span className="text-red-600">*</span></label>
              <input id="am-ordno" required placeholder="เช่น 45" value={orderNo} onFocus={(e) => e.target.select()} onChange={(e) => { const v = e.target.value; const m = v.match(/^([^/]+)\/(25\d{2})$/); if (m) { setOrderNo(m[1].trim()); setOrderYear(m[2]); } else setOrderNo(v); }} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base" />
            </div>
            <div className="space-y-1">
              <label htmlFor="am-ordyr" className="block text-xs font-semibold text-slate-800">ปีคำสั่ง (พ.ศ.) <span className="text-red-600">*</span></label>
              <input id="am-ordyr" required inputMode="numeric" maxLength={4} value={orderYear} onFocus={(e) => e.target.select()} onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base" />
            </div>
            <div className="space-y-1">
              <label htmlFor="am-date" className="block text-xs font-semibold text-slate-800">วันที่ลงนามคำสั่ง</label>
              <input id="am-date" type="date" value={signedDate} onChange={(e) => setSignedDate(e.target.value)} className="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base" />
            </div>
            <div className="sm:col-span-3">
              <HybridFileField label="แนบไฟล์คำสั่งแก้ไข (PDF / ลิงก์)" value={pdfUrl} onChange={setPdfUrl} folderPrefix="staff_center_orders" userId={userId} compact />
            </div>
          </div>
        )}

        <div className="space-y-1">
          <label htmlFor="am-reason" className="block text-xs font-semibold text-slate-800">เหตุผลตามคำร้องขอแก้ไขคณะทำงาน</label>
          <input id="am-reason" placeholder="เช่น ลาออก 1 คน และแต่งตั้งทดแทน 1 คน / ปรับสลับตำแหน่ง" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-10 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </div>

        <AmendmentNewMemberBox
          newMembers={newMembers}
          defaultLocation={{
            province: center.province,
            district: center.district,
            subdistrict: center.subdistrict,
            postcode: center.postcode,
          }}
          onChange={setNewMembers}
        />

        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${previewStats.overQuota || previewStats.missing.length > 0 ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            โควตาหลังปรับ: {previewStats.activeCount.toLocaleString('th-TH')} / {maxQuota.toLocaleString('th-TH')} คน • เปลี่ยนแปลงรวม {totalChangeCount.toLocaleString('th-TH')} รายการ
          </span>
          <span>{previewStats.missing.length === 0 ? 'องค์ประกอบครบ 5 ตำแหน่ง' : `หลังปรับจะขาด: ${previewStats.missing.join(', ')}`}</span>
        </div>

        <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          {drafts.map((d) => {
            const changed = d.role !== d.origRole || d.status !== d.origStatus;
            return (
              <div key={d.id} className={`flex flex-col gap-2 rounded-xl border p-2.5 sm:flex-row sm:items-center sm:justify-between ${changed ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200 bg-white'}`}>
                <span className="min-w-0 truncate text-xs font-bold text-slate-900">{d.fullName}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label={`ตำแหน่งของ ${d.fullName}`} value={d.role} onChange={(e) => setDrafts((prev) => prev.map((x) => (x.id === d.id ? { ...x, role: e.target.value } : x)))} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold">
                    {COMMITTEE_ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                    {!COMMITTEE_ROLE_OPTIONS.includes(d.role as any) && <option value={d.role}>{d.role}</option>}
                  </select>
                  <select aria-label={`สถานะวาระของ ${d.fullName}`} value={d.status} onChange={(e) => setDrafts((prev) => prev.map((x) => (x.id === d.id ? { ...x, status: e.target.value as 'active' | 'expired' } : x)))} className={`min-h-9 rounded-lg border px-2.5 py-1 text-xs font-bold ${d.status === 'expired' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}>
                    <option value="active">ดำรงตำแหน่ง</option>
                    <option value="expired">พ้นวาระ</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving || totalChangeCount === 0 || previewStats.overQuota} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : mode === 'queue' ? <Clock className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            <span>{mode === 'queue' ? `บันทึกเข้าคิวรอคำสั่ง (${totalChangeCount} รายการ)` : `บันทึกคำสั่งแก้ไขทันที (${totalChangeCount} รายการ)`}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
