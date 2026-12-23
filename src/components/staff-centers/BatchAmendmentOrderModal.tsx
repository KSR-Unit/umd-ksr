'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Loader2, Printer, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';
import type { MasterCenter, PendingAmendmentData } from '@/types/staffCenters';
import { fetchAllPendingAmendmentCenters } from '@/services/staffCentersService';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { openBatchAmendmentOrderPrint } from '@/utils/amendmentOrderPrint';

interface Props {
  open: boolean;
  onClose: () => void;
  defaultProvince?: string;
  isAdmin: boolean;
  userId: string;
  batchId?: string;
  batchTitle?: string;
  presetCenters?: MasterCenter[];
  onSaved: () => void;
}

export function BatchAmendmentOrderModal({
  open,
  onClose,
  defaultProvince = '',
  isAdmin,
  userId,
  batchId,
  batchTitle,
  presetCenters,
  onSaved,
}: Props) {
  const { toast } = useFeedback();
  const [allCenters, setAllCenters] = useState<MasterCenter[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [provFilter, setProvFilter] = useState(defaultProvince);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchRound, setBatchRound] = useState('');
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [signedDateIso, setSignedDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [pdfUrl, setPdfUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setBatchRound('');
    setOrderNo('');
    setOrderYear(String(new Date().getFullYear() + 543));
    setSignedDateIso(new Date().toISOString().slice(0, 10));
    setPdfUrl('');
    setProvFilter(defaultProvince);
    setLoadingList(true);
    const listPromise = presetCenters ? Promise.resolve(presetCenters) : fetchAllPendingAmendmentCenters(defaultProvince || undefined);
    listPromise
      .then((list) => {
        setAllCenters(list);
        setSelectedIds(list.map((c) => c.id));
      })
      .catch(() => setAllCenters([]))
      .finally(() => setLoadingList(false));
  }, [open, defaultProvince, presetCenters]);

  const visibleCenters = useMemo(
    () => (provFilter ? allCenters.filter((c) => c.province === provFilter) : allCenters),
    [allCenters, provFilter]
  );

  const selectedCenters = useMemo(
    () => allCenters.filter((c) => selectedIds.includes(c.id)),
    [allCenters, selectedIds]
  );

  const normalizedBatchNo = useMemo(() => {
    const raw = batchRound.trim();
    if (!raw) return '';
    return raw.includes('/') ? raw : `${raw}/${orderYear || new Date().getFullYear() + 543}`;
  }, [batchRound, orderYear]);

  const toggleAllVisible = () => {
    const visIds = visibleCenters.map((c) => c.id);
    const allSel = visIds.length > 0 && visIds.every((id) => selectedIds.includes(id));
    if (allSel) setSelectedIds((prev) => prev.filter((id) => !visIds.includes(id)));
    else setSelectedIds((prev) => Array.from(new Set([...prev, ...visIds])));
  };

  const handlePrintDraft = async () => {
    if (selectedCenters.length === 0) {
      toast('กรุณาเลือกศูนย์อย่างน้อย 1 ศูนย์เพื่อพิมพ์ร่างคำสั่งแก้ไข', 'info');
      return;
    }
    await openBatchAmendmentOrderPrint(selectedCenters, {
      batchNo: normalizedBatchNo,
      orderNo,
      orderYear,
      signedDateIso,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      toast('กรุณาเลือกศูนย์อย่างน้อย 1 ศูนย์', 'error');
      return;
    }
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/batch-amendment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({
          action: 'commit_batch',
          batchId: batchId || undefined,
          centerIds: selectedIds,
          batchNo: normalizedBatchNo,
          orderNo: orderNo.trim(),
          orderYear: orderYear.trim(),
          signedDate: signedDateIso,
          pdfUrl: pdfUrl.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'บันทึกคำสั่งแก้ไขไม่สำเร็จ');

      toast(
        `บันทึกคำสั่งแก้ไขคณะทำงานที่ ${orderNo}/${orderYear} สำเร็จรวม ${selectedIds.length.toLocaleString('th-TH')} ศูนย์`
      );
      onSaved();
      onClose();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="บันทึกคำสั่งแก้ไขคณะทำงานเป็นชุด (หลายศูนย์พร้อมกัน)"
      subtitle={batchTitle ? `กำลังปิดชุด: ${batchTitle}` : 'รวบรวมศูนย์ที่มีคำร้องขอแก้ไขคณะทำงาน พิมพ์ร่างคำสั่งพร้อมบัญชีแนบท้าย และกรอกเลขคำสั่งครั้งเดียวทั้งชุด'}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <span className="text-xs font-bold text-amber-950">
            พิมพ์ร่างคำสั่งแก้ไขคณะทำงานตามศูนย์ที่ติ๊กเลือก ({selectedCenters.length.toLocaleString('th-TH')} ศูนย์):
          </span>
          <button type="button" onClick={handlePrintDraft} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100">
            <Printer className="h-3.5 w-3.5" />
            <span>พิมพ์ร่างคำสั่งแก้ไข + บัญชีแนบท้าย</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <label htmlFor="ba-ordno" className="block text-sm font-semibold text-slate-800">คำสั่งแก้ไข ที่ <span className="text-red-600">*</span></label>
            <input
              id="ba-ordno"
              required
              placeholder="เช่น 310"
              value={orderNo}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const v = e.target.value;
                const m = v.match(/^([^/]+)\/(25\d{2})$/);
                if (m) { setOrderNo(m[1].trim()); setOrderYear(m[2]); }
                else setOrderNo(v);
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="ba-ordyr" className="block text-sm font-semibold text-slate-800">ปี พ.ศ. <span className="text-red-600">*</span></label>
            <input id="ba-ordyr" required inputMode="numeric" maxLength={4} value={orderYear} onFocus={(e) => e.target.select()} onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="ba-batch" className="block text-sm font-semibold text-slate-800">ครั้งที่ (ถ้ามี)</label>
            <input id="ba-batch" placeholder="เช่น 4/2569" value={batchRound} onChange={(e) => setBatchRound(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="ba-signed" className="block text-sm font-semibold text-slate-800">วันที่ลงนาม <span className="text-red-600">*</span></label>
            <input id="ba-signed" type="date" required value={signedDateIso} onChange={(e) => setSignedDateIso(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
        </div>

        <HybridFileField label="แนบไฟล์คำสั่งแก้ไขคณะทำงานชุดนี้ (PDF หรือลิงก์)" value={pdfUrl} onChange={setPdfUrl} folderPrefix="staff_center_orders" userId={userId} compact />

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700">
              เลือกแล้ว {selectedIds.length.toLocaleString('th-TH')} / {allCenters.length.toLocaleString('th-TH')} ศูนย์ในคิวรอคำสั่งแก้ไข
            </span>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <select aria-label="กรองจังหวัดในคิวแก้ไข" value={provFilter} onChange={(e) => setProvFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold">
                  <option value="">ทุกจังหวัด</option>
                  {THAI_PROVINCES.map((p) => <option key={p} value={p}>{formatProvinceLabel(p)}</option>)}
                </select>
              )}
              <button type="button" onClick={toggleAllVisible} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <CheckSquare className="h-3.5 w-3.5" /><span>สลับเลือกทั้งหมดที่แสดง</span>
              </button>
            </div>
          </div>

          <div className="max-h-60 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            {loadingList ? (
              <p className="py-6 text-center text-xs text-slate-500">กำลังโหลดคิวรอคำสั่งแก้ไขคณะทำงาน...</p>
            ) : visibleCenters.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">ยังไม่มีศูนย์ในคิวรอคำสั่งแก้ไขคณะทำงาน</p>
            ) : (
              visibleCenters.map((c) => {
                const st = (c.pending_amendment_data || { changes: [], new_members: [], reason: '' }) as PendingAmendmentData;
                const chCount = (st.changes?.length || 0) + (st.new_members?.length || 0);
                return (
                  <label key={c.id} className="flex cursor-pointer flex-col gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:bg-amber-50/40 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input type="checkbox" checked={selectedIds.includes(c.id)} onChange={() => setSelectedIds((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                      <span className="font-bold text-blue-700">{c.center_code}</span>
                      <span className="truncate font-medium text-slate-800">{formatThaiArea(c.subdistrict, c.district, c.province)}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-amber-800">
                      แก้ไข {chCount.toLocaleString('th-TH')} รายการ{st.reason ? ` • ${st.reason}` : ''}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving || selectedIds.length === 0} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>ยืนยันออกคำสั่งแก้ไข ({selectedIds.length.toLocaleString('th-TH')} ศูนย์)</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
