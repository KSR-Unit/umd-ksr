'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, CalendarClock, Loader2, RotateCcw, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import type { MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { addDaysIso, addTermYearsIso, formatThaiDateMedium } from '@/utils/termDateHelpers';

interface Props {
  open: boolean;
  onClose: () => void;
  userId: string;
  batchId?: string;
  batchTitle?: string;
  presetCenters?: MasterCenter[];
  onSaved: () => void;
}

function buildInitialPerCenterDates(centers: MasterCenter[], fallbackStart: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const c of centers) {
    const nextDay = c.current_term_end_date ? addDaysIso(c.current_term_end_date, 1) : '';
    map[c.id] = nextDay || fallbackStart;
  }
  return map;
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
  const [termYears, setTermYears] = useState(3);
  const [perCenterStart, setPerCenterStart] = useState<Record<string, string>>({});
  const [pdfUrl, setPdfUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    const now = new Date().toISOString().slice(0, 10);
    setOrderNo('');
    setOrderYear(String(new Date().getFullYear() + 543));
    setSignedDate(now);
    setTermYears(3);
    setPerCenterStart(buildInitialPerCenterDates(presetCenters, now));
    setPdfUrl('');
    setErrorMsg('');
    fetchRegistrySettings()
      .then((cfg) => {
        setTermYears(cfg.default_term_years || 3);
      })
      .catch(() => {});
  }, [open, presetCenters]);

  const applyAllSameDate = (iso: string) => {
    const next: Record<string, string> = {};
    for (const c of presetCenters) next[c.id] = iso;
    setPerCenterStart(next);
  };

  const resetAutoContinuity = () => {
    setPerCenterStart(buildInitialPerCenterDates(presetCenters, signedDate));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (presetCenters.length === 0) {
      setErrorMsg('ไม่พบศูนย์ในชุดที่เลือก');
      return;
    }
    const perCenterEffectiveDates: Record<string, { startDate: string; endDate: string }> = {};
    for (const c of presetCenters) {
      const startDate = (perCenterStart[c.id] || signedDate).trim();
      if (!startDate) {
        setErrorMsg(`กรุณาระบุวันที่มีผลของศูนย์ ${c.center_code}`);
        return;
      }
      perCenterEffectiveDates[c.id] = { startDate, endDate: addTermYearsIso(startDate, termYears) };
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
          termStartDate: signedDate,
          termEndDate: addTermYearsIso(signedDate, termYears),
          perCenterEffectiveDates,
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
      subtitle={`จำนวน ${presetCenters.length.toLocaleString('th-TH')} ศูนย์ • ใช้เลขคำสั่งและวันที่ลงนามร่วมกัน โดยกำหนดวันมีผลแยกรายศูนย์ได้`}
      maxWidthClass="max-w-3xl"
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
              placeholder="เช่น 321 หรือ 321/2569"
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
            <input id="be-signed" type="date" required value={signedDate} onChange={(e) => setSignedDate(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
        </div>

        <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-950">
              <CalendarClock className="h-4 w-4 text-emerald-700" />
              วันที่มีผลบังคับใช้แยกรายศูนย์ (วาระใหม่ {termYears} ปี)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={resetAutoContinuity} className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-bold text-emerald-800 hover:bg-emerald-50">
                <RotateCcw className="h-3 w-3" /><span>ต่อจากวันครบวาระเดิม</span>
              </button>
              <button type="button" onClick={() => applyAllSameDate(signedDate)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50">
                ใช้วันที่ลงนามทั้งชุด
              </button>
            </div>
          </div>

          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {presetCenters.map((c, idx) => {
              const effStart = perCenterStart[c.id] || signedDate;
              const effEnd = addTermYearsIso(effStart, termYears);
              return (
                <div key={c.id} className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-200/80 bg-white p-2.5 text-xs sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">
                      <span className="text-slate-500">{idx + 1}.</span> <span className="text-blue-700">{c.center_code}</span> • {formatThaiArea(c.subdistrict, c.district, c.province)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      วาระเดิมสิ้นสุด: {c.current_term_end_date ? formatThaiDateMedium(c.current_term_end_date) : 'ไม่ระบุ'}
                      {effEnd ? ` → ครบวาระใหม่: ${formatThaiDateMedium(effEnd)}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <label htmlFor={`eff-${c.id}`} className="text-[11px] font-bold text-slate-700">มีผล:</label>
                    <input
                      id={`eff-${c.id}`}
                      type="date"
                      required
                      value={effStart}
                      onChange={(e) => setPerCenterStart((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      className="min-h-10 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-base sm:text-xs"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <HybridFileField label="แนบไฟล์คำสั่งต่อวาระ (PDF หรือลิงก์)" value={pdfUrl} onChange={setPdfUrl} folderPrefix="staff_center_orders" userId={userId} compact />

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
