'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CalendarClock, CheckSquare, Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import type { CenterCommittee, MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { useFeedback } from '@/components/ui/ToastProvider';

interface Props {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  committees: CenterCommittee[];
  userId: string;
  onSaved: () => Promise<void>;
}

function addYearsIso(startIso: string, years: number): string {
  const parts = startIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const d = new Date(Date.UTC(parts[0] + years, parts[1] - 1, parts[2] - 1));
  return d.toISOString().slice(0, 10);
}

export function CommitteeExtensionModal({ open, onClose, center, committees, userId, onSaved }: Props) {
  const { toast } = useFeedback();
  const todayIso = new Date().toISOString().slice(0, 10);
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [signedDate, setSignedDate] = useState(todayIso);
  const [termStartDate, setTermStartDate] = useState(todayIso);
  const [termEndDate, setTermEndDate] = useState(() => addYearsIso(todayIso, 3));
  const [termYearsPreset, setTermYearsPreset] = useState<number>(3);
  const [unlockEndDate, setUnlockEndDate] = useState(false);
  const [pdfUrl, setPdfUrl] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expireUnselected, setExpireUnselected] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const now = new Date().toISOString().slice(0, 10);
    setErrorMsg('');
    setOrderNo('');
    setOrderYear(String(new Date().getFullYear() + 543));
    setSignedDate(now);
    setTermStartDate(now);
    setTermYearsPreset(3);
    setTermEndDate(addYearsIso(now, 3));
    setUnlockEndDate(false);
    setPdfUrl('');
    setExpireUnselected(false);
    setSelectedIds(committees.filter((c) => c.term_status !== 'expired').map((c) => c.id));
    fetchRegistrySettings()
      .then((cfg) => {
        const yrs = cfg.default_term_years || 3;
        setTermYearsPreset(yrs);
        setTermEndDate(addYearsIso(now, yrs));
      })
      .catch(() => {});
  }, [open, committees]);

  const applyPresetYears = (years: number) => {
    setTermYearsPreset(years);
    if (termStartDate && !unlockEndDate) setTermEndDate(addYearsIso(termStartDate, years));
  };

  const toggleAll = () => {
    setSelectedIds((prev) => (prev.length === committees.length ? [] : committees.map((c) => c.id)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (selectedIds.length === 0) {
      setErrorMsg('กรุณาเลือกรายชื่อคณะทำงานที่ได้รับการต่อวาระอย่างน้อย 1 คน');
      return;
    }
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/committee-lifecycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify({
          action: 'extension',
          centerId: center.id,
          orderNo: orderNo.trim(),
          orderYear: orderYear.trim(),
          signedDate,
          termStartDate,
          termEndDate,
          pdfUrl,
          selectedIds,
          expireUnselected,
        }),
      });
      const json = await res.json();
      if (!res.ok) { setErrorMsg(json.error || 'บันทึกคำสั่งต่อวาระไม่สำเร็จ'); return; }
      toast(json.summary || 'บันทึกคำสั่งต่อวาระเรียบร้อยแล้ว');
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
      title="บันทึกคำสั่งต่อวาระคณะทำงาน"
      subtitle={`${center.name} (${center.center_code}) • กำหนดวาระใหม่พร้อมคำนวณวันครบวาระอัตโนมัติ`}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="ex-ordno" className="block text-sm font-semibold text-slate-800">เลขที่คำสั่งต่อวาระ <span className="text-red-600">*</span></label>
            <input
              id="ex-ordno"
              required
              placeholder="เช่น 88"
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
            <label htmlFor="ex-ordyr" className="block text-sm font-semibold text-slate-800">ปีคำสั่ง (พ.ศ.) <span className="text-red-600">*</span></label>
            <input id="ex-ordyr" required inputMode="numeric" maxLength={4} value={orderYear} onFocus={(e) => e.target.select()} onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="ex-signed" className="block text-sm font-semibold text-slate-800">วันที่นายทะเบียนลงนาม</label>
            <input id="ex-signed" type="date" value={signedDate} onChange={(e) => setSignedDate(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-950"><CalendarClock className="h-4 w-4 text-blue-600" />ช่วงระยะเวลาวาระใหม่</span>
            <div className="flex gap-1.5">
              {[2, 3, 4].map((yr) => (
                <button key={yr} type="button" onClick={() => applyPresetYears(yr)} className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${termYearsPreset === yr ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                  คราวละ {yr} ปี
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="ex-start" className="block text-xs font-semibold text-slate-800">วันเริ่มวาระใหม่ <span className="text-red-600">*</span></label>
              <input id="ex-start" type="date" required value={termStartDate} onChange={(e) => { setTermStartDate(e.target.value); if (!unlockEndDate) setTermEndDate(addYearsIso(e.target.value, termYearsPreset)); }} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label htmlFor="ex-end" className="block text-xs font-semibold text-slate-800">วันครบวาระ <span className="text-red-600">*</span></label>
                <button
                  type="button"
                  onClick={() => {
                    const nextUnlock = !unlockEndDate;
                    setUnlockEndDate(nextUnlock);
                    if (!nextUnlock && termStartDate) setTermEndDate(addYearsIso(termStartDate, termYearsPreset));
                  }}
                  className="text-[11px] font-bold text-blue-700 hover:underline"
                >
                  {unlockEndDate ? 'คำนวณอัตโนมัติ' : 'กำหนดวันเอง'}
                </button>
              </div>
              <input
                id="ex-end"
                type="date"
                required
                readOnly={!unlockEndDate}
                value={termEndDate}
                onChange={(e) => setTermEndDate(e.target.value)}
                className={`min-h-11 w-full rounded-xl border px-3 py-2 text-base ${!unlockEndDate ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-300 bg-white'}`}
              />
            </div>
          </div>
        </div>

        <HybridFileField label="แนบไฟล์คำสั่งต่อวาระ (PDF / ลิงก์)" value={pdfUrl} onChange={setPdfUrl} folderPrefix="staff_center_orders" userId={userId} compact />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">เลือกต่อวาระแล้ว {selectedIds.length.toLocaleString('th-TH')} / {committees.length.toLocaleString('th-TH')} คน</span>
            <button type="button" onClick={toggleAll} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
              <CheckSquare className="h-3.5 w-3.5" /><span>{selectedIds.length === committees.length ? 'ยกเลิกทั้งหมด' : 'เลือกทั้งหมด'}</span>
            </button>
          </div>
          <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            {committees.map((cm) => (
              <label key={cm.id} className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:bg-blue-50/40">
                <span className="flex items-center gap-2 font-semibold text-slate-900">
                  <input type="checkbox" checked={selectedIds.includes(cm.id)} onChange={() => setSelectedIds((p) => (p.includes(cm.id) ? p.filter((x) => x !== cm.id) : [...p, cm.id]))} className="h-4 w-4 rounded" />
                  <span>{cm.title || ''}{cm.first_name} {cm.last_name}</span>
                </span>
                <span className="text-[11px] font-semibold text-blue-700">{cm.committee_role}</span>
              </label>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-amber-900">
            <input type="checkbox" checked={expireUnselected} onChange={(e) => setExpireUnselected(e.target.checked)} className="h-4 w-4 rounded" />
            <span>ปรับรายชื่อที่ไม่ได้เลือกข้างต้นเป็น "หมดวาระ / พ้นตำแหน่ง" อัตโนมัติ</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving || selectedIds.length === 0} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>บันทึกคำสั่งต่อวาระ ({selectedIds.length.toLocaleString('th-TH')} คน)</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
