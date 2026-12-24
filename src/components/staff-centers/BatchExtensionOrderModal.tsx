'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CalendarClock, Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import type { MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';

interface Props {
  open: boolean;
  onClose: () => void;
  userId: string;
  batchId?: string;
  batchTitle?: string;
  presetCenters?: MasterCenter[];
  onSaved: () => void;
}

function addYearsIso(startIso: string, years: number): string {
  const parts = startIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const d = new Date(Date.UTC(parts[0] + years, parts[1] - 1, parts[2] - 1));
  return d.toISOString().slice(0, 10);
}

export function BatchExtensionOrderModal({
  open,
  onClose,
  userId,
  batchId,
  batchTitle,
  presetCenters = [],
  onSaved,
}: Props) {
  const { toast } = useFeedback();
  const todayIso = new Date().toISOString().slice(0, 10);
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [signedDate, setSignedDate] = useState(todayIso);
  const [termStartDate, setTermStartDate] = useState(todayIso);
  const [termEndDate, setTermEndDate] = useState(() => addYearsIso(todayIso, 3));
  const [termYears, setTermYears] = useState(3);
  const [unlockEndDate, setUnlockEndDate] = useState(false);
  const [pdfUrl, setPdfUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    const now = new Date().toISOString().slice(0, 10);
    setOrderNo('');
    setOrderYear(String(new Date().getFullYear() + 543));
    setSignedDate(now);
    setTermStartDate(now);
    setTermYears(3);
    setTermEndDate(addYearsIso(now, 3));
    setUnlockEndDate(false);
    setPdfUrl('');
    setErrorMsg('');
    fetchRegistrySettings()
      .then((cfg) => {
        const yrs = cfg.default_term_years || 3;
        setTermYears(yrs);
        setTermEndDate(addYearsIso(now, yrs));
      })
      .catch(() => {});
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (presetCenters.length === 0) {
      setErrorMsg('ไม่พบศูนย์ในชุดที่เลือก');
      return;
    }
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/batch-extension', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({
          action: 'commit_batch',
          batchId,
          centerIds: presetCenters.map((c) => c.id),
          orderNo: orderNo.trim(),
          orderYear: orderYear.trim(),
          signedDate,
          termStartDate,
          termEndDate,
          pdfUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'บันทึกคำสั่งต่อวาระแบบกลุ่มไม่สำเร็จ');
        return;
      }
      toast(json.summary || 'บันทึกคำสั่งต่อวาระเรียบร้อยแล้ว');
      onSaved();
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
      title={batchTitle ? `บันทึกเลขคำสั่งต่อวาระ • ${batchTitle}` : 'บันทึกคำสั่งต่อวาระคณะทำงานเป็นชุด'}
      subtitle={`จำนวน ${presetCenters.length.toLocaleString('th-TH')} ศูนย์ • ต่อวาระให้คณะทำงานที่ดำรงตำแหน่งทั้งหมดในชุดนี้`}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="be-no" className="block text-sm font-semibold text-slate-800">เลขที่คำสั่งต่อวาระ <span className="text-red-600">*</span></label>
            <input
              id="be-no"
              required
              placeholder="เช่น 157 หรือ 157/2569"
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
            <label htmlFor="be-yr" className="block text-sm font-semibold text-slate-800">ปี พ.ศ. <span className="text-red-600">*</span></label>
            <input id="be-yr" required inputMode="numeric" maxLength={4} value={orderYear} onFocus={(e) => e.target.select()} onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="be-signed" className="block text-sm font-semibold text-slate-800">วันที่ลงนาม <span className="text-red-600">*</span></label>
            <input id="be-signed" type="date" required value={signedDate} onChange={(e) => { setSignedDate(e.target.value); setTermStartDate(e.target.value); if (!unlockEndDate) setTermEndDate(addYearsIso(e.target.value, termYears)); }} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-950">
            <span className="inline-flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-emerald-700" />กำหนดวาระใหม่ ({termYears} ปี)</span>
            <button type="button" onClick={() => { const next = !unlockEndDate; setUnlockEndDate(next); if (!next && termStartDate) setTermEndDate(addYearsIso(termStartDate, termYears)); }} className="text-blue-700 hover:underline">
              {unlockEndDate ? 'คำนวณอัตโนมัติ' : 'กำหนดวันครบวาระเอง'}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="be-start" className="block text-xs font-semibold text-slate-800">วันเริ่มวาระ <span className="text-red-600">*</span></label>
              <input id="be-start" type="date" required value={termStartDate} onChange={(e) => { setTermStartDate(e.target.value); if (!unlockEndDate) setTermEndDate(addYearsIso(e.target.value, termYears)); }} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
            </div>
            <div className="space-y-1">
              <label htmlFor="be-end" className="block text-xs font-semibold text-slate-800">วันครบวาระ <span className="text-red-600">*</span></label>
              <input id="be-end" type="date" required readOnly={!unlockEndDate} value={termEndDate} onChange={(e) => setTermEndDate(e.target.value)} className={`min-h-11 w-full rounded-xl border px-3 py-2 text-base ${!unlockEndDate ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-300 bg-white'}`} />
            </div>
          </div>
        </div>

        <HybridFileField label="แนบไฟล์คำสั่งต่อวาระ (PDF หรือลิงก์)" value={pdfUrl} onChange={setPdfUrl} folderPrefix="staff_center_orders" userId={userId} compact />

        <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
          {presetCenters.map((c, idx) => (
            <div key={c.id} className="rounded-lg bg-white px-2.5 py-1.5 font-medium text-slate-800">
              <span className="font-bold text-slate-500">{idx + 1}.</span> <span className="font-bold text-blue-700">{c.center_code}</span> • {formatThaiArea(c.subdistrict, c.district, c.province)}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>ยืนยันต่อวาระ ({presetCenters.length.toLocaleString('th-TH')} ศูนย์)</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
