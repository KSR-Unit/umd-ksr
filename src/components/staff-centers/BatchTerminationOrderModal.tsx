'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, ShieldOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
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

const REASON_PRESETS = [
  'คณะทำงานขอแจ้งยุติ / ยกเลิกการดำเนินงานศูนย์',
  'ศูนย์ไม่มีผลการดำเนินงานต่อเนื่องตามเกณฑ์มาตรฐาน',
  'ครบวาระและไม่ได้ขอต่อวาระ / ขาดคุณสมบัติองค์ประกอบคณะทำงาน',
  'ควบรวมหรือเปลี่ยนแปลงพื้นที่รับผิดชอบ',
  'อื่นๆ (ระบุเพิ่มเติม)',
];

export function BatchTerminationOrderModal({
  open,
  onClose,
  userId,
  batchId,
  batchTitle,
  presetCenters = [],
  onSaved,
}: Props) {
  const { toast } = useFeedback();
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [signedDate, setSignedDate] = useState(new Date().toISOString().slice(0, 10));
  const [reasonPreset, setReasonPreset] = useState(REASON_PRESETS[0]);
  const [customReason, setCustomReason] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [disableAccounts, setDisableAccounts] = useState(true);
  const [expireCommittees, setExpireCommittees] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setOrderNo('');
    setOrderYear(String(new Date().getFullYear() + 543));
    setSignedDate(new Date().toISOString().slice(0, 10));
    setReasonPreset(REASON_PRESETS[0]);
    setCustomReason('');
    setPdfUrl('');
    setDisableAccounts(true);
    setExpireCommittees(true);
    setErrorMsg('');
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
      const reason = [reasonPreset, customReason.trim()].filter(Boolean).join(' — ');
      const res = await fetch('/api/staff-centers/batch-termination', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({
          action: 'commit_batch',
          batchId,
          centerIds: presetCenters.map((c) => c.id),
          terminationOrderNo: orderNo.trim(),
          terminationOrderYear: orderYear.trim(),
          terminationDateIso: signedDate,
          reason,
          pdfUrl,
          disableAccounts,
          expireCommittees,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'บันทึกคำสั่งยุติศูนย์แบบกลุ่มไม่สำเร็จ');
        return;
      }
      toast(json.summary || 'บันทึกคำสั่งยุติศูนย์เรียบร้อยแล้ว');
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
      title={batchTitle ? `บันทึกเลขคำสั่งยุติศูนย์ • ${batchTitle}` : 'บันทึกคำสั่งยุบ / ยกเลิกศูนย์เป็นชุด'}
      subtitle={`จำนวน ${presetCenters.length.toLocaleString('th-TH')} ศูนย์`}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <span>ศูนย์ทั้งหมด <strong>{presetCenters.length.toLocaleString('th-TH')} แห่ง</strong> ในชุดนี้จะย้ายไปหมวด <strong>ยุติ</strong> และถูกตัดออกจากหน้าติดตามการส่งรายงานประจำเดือนทันที</span>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-800">{errorMsg}</div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="bt-no" className="block text-sm font-semibold text-slate-800">เลขที่คำสั่งยุติ <span className="text-red-600">*</span></label>
            <input
              id="bt-no"
              required
              placeholder="เช่น 2 หรือ 2/2569"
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
            <label htmlFor="bt-yr" className="block text-sm font-semibold text-slate-800">ปี พ.ศ. <span className="text-red-600">*</span></label>
            <input id="bt-yr" required inputMode="numeric" maxLength={4} value={orderYear} onFocus={(e) => e.target.select()} onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="bt-date" className="block text-sm font-semibold text-slate-800">วันที่ลงนาม <span className="text-red-600">*</span></label>
            <input id="bt-date" type="date" required value={signedDate} onChange={(e) => setSignedDate(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="bt-reason" className="block text-sm font-semibold text-slate-800">เหตุผลการยุติศูนย์</label>
          <select id="bt-reason" value={reasonPreset} onChange={(e) => setReasonPreset(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base">
            {REASON_PRESETS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <input placeholder="รายละเอียดเพิ่มเติม (ถ้ามี)..." value={customReason} onChange={(e) => setCustomReason(e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </div>

        <HybridFileField label="แนบไฟล์คำสั่งยุติศูนย์ (PDF หรือลิงก์)" value={pdfUrl} onChange={setPdfUrl} folderPrefix="staff_center_orders" userId={userId} compact />

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-800">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={disableAccounts} onChange={(e) => setDisableAccounts(e.target.checked)} className="h-4 w-4 rounded" />
            <span>ปิดสิทธิ์บัญชีล็อกอินของศูนย์และคณะทำงานในทุกศูนย์ที่เลือก</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input type="checkbox" checked={expireCommittees} onChange={(e) => setExpireCommittees(e.target.checked)} className="h-4 w-4 rounded" />
            <span>ปรับสถานะคณะทำงานในทุกศูนย์ที่เลือกเป็นพ้นวาระทั้งหมด</span>
          </label>
        </div>

        <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
          {presetCenters.map((c, idx) => (
            <div key={c.id} className="rounded-lg bg-white px-2.5 py-1.5 font-medium text-slate-800">
              <span className="font-bold text-slate-500">{idx + 1}.</span> <span className="font-bold text-blue-700">{c.center_code}</span> • {formatThaiArea(c.subdistrict, c.district, c.province)}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-rose-600 px-5 py-2 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldOff className="h-4 w-4" />}
            <span>ยืนยันยุติศูนย์ ({presetCenters.length.toLocaleString('th-TH')} ศูนย์)</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
