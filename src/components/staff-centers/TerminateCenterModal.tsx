'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, ShieldOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { useFeedback } from '@/components/ui/ToastProvider';

interface Props {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  userId: string;
  onTerminated: () => Promise<void>;
}

const REASON_PRESETS = [
  'คณะทำงานขอยุบเลิกศูนย์ด้วยตนเอง',
  'ไม่ผ่านเกณฑ์ประเมินมาตรฐานต่อเนื่อง',
  'ไม่สามารถดำเนินงานหรือขาดคณะทำงานหลัก',
  'ควบรวมพื้นที่ให้บริการกับศูนย์ใกล้เคียง',
  'อื่นๆ',
];

export function TerminateCenterModal({ open, onClose, center, userId, onTerminated }: Props) {
  const { toast } = useFeedback();
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [signedDate, setSignedDate] = useState(new Date().toISOString().slice(0, 10));
  const [reasonPreset, setReasonPreset] = useState(REASON_PRESETS[0]);
  const [customReason, setCustomReason] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [disableAccounts, setDisableAccounts] = useState(true);
  const [expireCommittees, setExpireCommittees] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setOrderNo('');
    setOrderYear(String(new Date().getFullYear() + 543));
    setSignedDate(new Date().toISOString().slice(0, 10));
    setReasonPreset(REASON_PRESETS[0]);
    setCustomReason('');
    setPdfUrl('');
    setDisableAccounts(true);
    setExpireCommittees(true);
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const finalReason = reasonPreset === 'อื่นๆ' ? customReason.trim() : [reasonPreset, customReason.trim()].filter(Boolean).join(' — ');
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/terminate-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify({
          action: 'terminate',
          centerId: center.id,
          terminationOrderNo: orderNo.trim(),
          terminationOrderYear: orderYear.trim(),
          terminationDateIso: signedDate,
          reason: finalReason,
          pdfUrl,
          disableAccounts,
          expireCommittees,
        }),
      });
      const json = await res.json();
      if (!res.ok) { setErrorMsg(json.error || 'บันทึกคำสั่งยุติศูนย์ไม่สำเร็จ'); return; }
      toast(json.summary || 'บันทึกคำสั่งยุติศูนย์เรียบร้อยแล้ว');
      await onTerminated();
      onClose();
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setSaving(false);
    }
  };

  const handleStageToQueue = async () => {
    setErrorMsg('');
    const finalReason = reasonPreset === 'อื่นๆ' ? customReason.trim() : [reasonPreset, customReason.trim()].filter(Boolean).join(' — ');
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/batch-termination', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify({
          action: 'stage',
          centerId: center.id,
          reason: finalReason,
          disableAccounts,
          expireCommittees,
        }),
      });
      const json = await res.json();
      if (!res.ok) { setErrorMsg(json.error || 'ส่งเข้าคิวรอคำสั่งยุติไม่สำเร็จ'); return; }
      toast(json.summary || 'ส่งศูนย์เข้าคิวรอคำสั่งยุติเป็นชุดแล้ว');
      await onTerminated();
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
      title="บันทึกคำสั่งยุบ / ยกเลิกศูนย์ไกล่เกลี่ยฯ"
      subtitle={`${center.name} (${center.center_code})`}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <span>เมื่อยืนยันยุติศูนย์ สถานะศูนย์จะย้ายไปหมวด <strong>ยุติ</strong> และตัดออกจากรายชื่อติดตามการส่งรายงานประจำเดือนทันที (การยกเลิกคำสั่งยุติในภายหลังทำได้เฉพาะผู้ดูแลระบบสูงสุด)</span>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-800">{errorMsg}</div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="tm-no" className="block text-sm font-semibold text-slate-800">เลขที่คำสั่งยุติ <span className="text-red-600">*</span></label>
            <input
              id="tm-no"
              required
              placeholder="เช่น 102"
              value={orderNo}
              onChange={(e) => {
                const v = e.target.value;
                const m = v.match(/^([^/]+)\/(25\d{2})$/);
                if (m) { setOrderNo(m[1].trim()); setOrderYear(m[2]); }
                else setOrderNo(v);
              }}
              className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="tm-yr" className="block text-sm font-semibold text-slate-800">ปีคำสั่ง (พ.ศ.) <span className="text-red-600">*</span></label>
            <input id="tm-yr" required inputMode="numeric" maxLength={4} value={orderYear} onFocus={(e) => e.target.select()} onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="tm-date" className="block text-sm font-semibold text-slate-800">วันที่ลงนามยุติ <span className="text-red-600">*</span></label>
            <input id="tm-date" type="date" required value={signedDate} onChange={(e) => setSignedDate(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="tm-reason" className="block text-sm font-semibold text-slate-800">เหตุผลการยุติ / ยกเลิกศูนย์</label>
          <select id="tm-reason" value={reasonPreset} onChange={(e) => setReasonPreset(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base">
            {REASON_PRESETS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <input placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)..." value={customReason} onChange={(e) => setCustomReason(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </div>

        <HybridFileField label="แนบไฟล์คำสั่งยุติศูนย์ (PDF หรือลิงก์)" value={pdfUrl} onChange={setPdfUrl} folderPrefix="staff_center_orders" userId={userId} />

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-semibold text-slate-800">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={disableAccounts} onChange={(e) => setDisableAccounts(e.target.checked)} className="h-4 w-4 rounded" />
            <span>ปิดสิทธิ์บัญชีล็อกอินของศูนย์และคณะทำงานทุกคนในศูนย์นี้ทันที</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={expireCommittees} onChange={(e) => setExpireCommittees(e.target.checked)} className="h-4 w-4 rounded" />
            <span>ปรับสถานะคณะทำงานในศูนย์นี้เป็นพ้นวาระทั้งหมด (ปลดล็อกตำแหน่งหลักให้ไปตั้งศูนย์ใหม่ได้)</span>
          </label>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="button" disabled={saving} onClick={handleStageToQueue} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
            <span>ส่งเข้าคิวยุติเป็นชุด (ยังไม่มีเลขคำสั่ง)</span>
          </button>
          <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldOff className="h-4 w-4" />}
            <span>ยืนยันยุติ / ยกเลิกศูนย์</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
