'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Download, FileText, Loader2, Printer, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import type { MasterCenter } from '@/types/staffCenters';
import { fetchAllReadyCenters } from '@/services/staffCentersService';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { downloadCsv } from '@/utils/csvHelper';
import { addYearsIsoDate, formatOfficialThaiDate } from '@/utils/registrarDocFormatters';
import { openRegistrarAnnouncementPrint, openRegistrarAppointmentOrderPrint } from '@/utils/registrarOfficialPrint';

interface BatchRegisterModalProps {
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

interface CreatedCredRow {
  center_code: string;
  center_name: string;
  province: string;
  unit_code: string;
  email: string;
  initialPassword: string;
}

export function BatchRegisterModal({
  open,
  onClose,
  defaultProvince = '',
  isAdmin,
  userId,
  batchId,
  batchTitle,
  presetCenters,
  onSaved,
}: BatchRegisterModalProps) {
  const { toast } = useFeedback();
  const [allCenters, setAllCenters] = useState<MasterCenter[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [provFilter, setProvFilter] = useState(defaultProvince);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchRound, setBatchRound] = useState('');
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [signedDateIso, setSignedDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [termYears, setTermYears] = useState(3);
  const [orderPdfUrl, setOrderPdfUrl] = useState('');
  const [autoProvision, setAutoProvision] = useState(true);
  const [saving, setSaving] = useState(false);
  const [createdCreds, setCreatedCreds] = useState<CreatedCredRow[] | null>(null);

  useEffect(() => {
    if (!open) return;
    const beYear = String(new Date().getFullYear() + 543);
    setCreatedCreds(null);
    setBatchRound('');
    setOrderNo('');
    setOrderYear(beYear);
    setSignedDateIso(new Date().toISOString().slice(0, 10));
    setOrderPdfUrl('');
    setAutoProvision(true);
    setProvFilter(defaultProvince);
    setLoadingList(true);
    const listPromise = presetCenters ? Promise.resolve(presetCenters) : fetchAllReadyCenters(defaultProvince || undefined);
    Promise.all([listPromise, fetchRegistrySettings()])
      .then(([list, cfg]) => {
        setAllCenters(list);
        setSelectedIds(list.map((c) => c.id));
        setTermYears(cfg.default_term_years || 3);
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

  const termEndPreview = useMemo(
    () => (signedDateIso ? addYearsIsoDate(signedDateIso, termYears) : ''),
    [signedDateIso, termYears]
  );

  const toggleAllVisible = () => {
    const visibleIds = visibleCenters.map((c) => c.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handlePrintDoc = async (kind: 'announcement' | 'order') => {
    if (selectedCenters.length === 0) {
      toast('กรุณาติ๊กเลือกศูนย์อย่างน้อย 1 ศูนย์เพื่อจัดพิมพ์', 'info');
      return;
    }
    const printOpts = { batchNo: normalizedBatchNo, orderNo, orderYear, signedDateIso };
    if (kind === 'announcement') await openRegistrarAnnouncementPrint(selectedCenters, printOpts);
    else await openRegistrarAppointmentOrderPrint(selectedCenters, printOpts);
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
      const res = await fetch('/api/staff-centers/batch-register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({
          batchId: batchId || undefined,
          centerIds: selectedIds,
          batchNo: normalizedBatchNo,
          orderNo: orderNo.trim(),
          orderYear: orderYear.trim(),
          signedDateIso,
          orderPdfUrl: orderPdfUrl.trim(),
          autoProvision,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ');

      toast(
        `ขึ้นทะเบียนศูนย์เรียบร้อย ${selectedIds.length.toLocaleString('th-TH')} ศูนย์ (ครั้งที่ ${normalizedBatchNo} • คำสั่งที่ ${orderNo}/${orderYear})`
      );
      onSaved();
      if (Array.isArray(json.createdAccounts) && json.createdAccounts.length > 0) {
        setCreatedCreds(json.createdAccounts);
      } else {
        onClose();
      }
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadCreds = () => {
    if (!createdCreds) return;
    downloadCsv(
      `รหัสเข้าใช้งานศูนย์ใหม่_คำสั่ง_${orderNo}-${orderYear}.csv`,
      ['รหัสศูนย์', 'ชื่อศูนย์', 'จังหวัด', 'รหัสผู้ใช้งาน', 'อีเมล', 'รหัสผ่านเริ่มต้น'],
      createdCreds.map((r) => [r.center_code, r.center_name, r.province, r.unit_code, r.email, r.initialPassword])
    );
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="บันทึกประกาศขึ้นทะเบียนศูนย์ & คำสั่งแต่งตั้งคณะทำงาน (เป็นชุด)"
      subtitle={batchTitle ? `กำลังปิดชุด: ${batchTitle}` : 'เลือกศูนย์ที่ตรวจผ่านทั้ง 2 ส่วนแล้ว เพื่อพิมพ์เอกสารเสนอลงนาม หรือกรอกเลขประกาศและคำสั่งครั้งเดียวทั้งชุด'}
      maxWidthClass="max-w-3xl"
    >
      {createdCreds ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950">
            <p className="font-bold">ขึ้นทะเบียนและสร้างบัญชีล็อกอินศูนย์ใหม่สำเร็จ {createdCreds.length.toLocaleString('th-TH')} ศูนย์</p>
            <p className="mt-1 text-xs">กรุณาดาวน์โหลดไฟล์รหัสผ่านเริ่มต้นเก็บไว้เพื่อแจ้งให้ศูนย์เข้าใช้งานระบบรายงานผล (จบโฟลการขึ้นทะเบียนศูนย์)</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={handleDownloadCreds} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>ดาวน์โหลดรหัสผ่านศูนย์ใหม่ (CSV)</span>
            </button>
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700">เสร็จสิ้น</button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
            <span className="text-xs font-bold text-indigo-950">พิมพ์เอกสารราชการคู่ฉบับตามรายชื่อศูนย์ที่ติ๊กเลือก ({selectedCenters.length.toLocaleString('th-TH')} ศูนย์):</span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handlePrintDoc('announcement')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
                <FileText className="h-3.5 w-3.5" /><span>1. พิมพ์ประกาศนายทะเบียน (ตั้งศูนย์)</span>
              </button>
              <button type="button" onClick={() => handlePrintDoc('order')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100">
                <Printer className="h-3.5 w-3.5" /><span>2. พิมพ์คำสั่งนายทะเบียน + บัญชีแนบท้าย</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <label htmlFor="br-batch" className="block text-sm font-semibold text-slate-800">ประกาศ/คำสั่ง ครั้งที่ <span className="text-red-600">*</span></label>
              <input
                id="br-batch"
                required
                placeholder="เช่น 9 หรือ 9/2569"
                value={batchRound}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setBatchRound(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="br-order-no" className="block text-sm font-semibold text-slate-800">คำสั่งนายทะเบียน ที่ <span className="text-red-600">*</span></label>
              <input
                id="br-order-no"
                required
                placeholder="เช่น 281"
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
              <label htmlFor="br-order-yr" className="block text-sm font-semibold text-slate-800">ปี พ.ศ. <span className="text-red-600">*</span></label>
              <input
                id="br-order-yr"
                required
                inputMode="numeric"
                maxLength={4}
                value={orderYear}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="br-signed" className="block text-sm font-semibold text-slate-800">วันที่ประกาศ / ลงนาม <span className="text-red-600">*</span></label>
              <input id="br-signed" type="date" required value={signedDateIso} onChange={(e) => setSignedDateIso(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
            </div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-950">
            <strong>ผลที่จะบันทึกอัตโนมัติ:</strong> ประกาศขึ้นทะเบียน ครั้งที่ <strong>{normalizedBatchNo || '...'}</strong> • คำสั่งแต่งตั้งคณะทำงาน ที่ <strong>{orderNo || '...'}/{orderYear || '...'}</strong> • นับวาระคณะทำงาน <strong>{termYears} ปี</strong> ({formatOfficialThaiDate(signedDateIso)} ถึง {formatOfficialThaiDate(termEndPreview)}) พร้อมกำหนดเลขเจ้าของเรื่อง <code>ยธ 0403 (...)</code> ทุกศูนย์
          </div>

          <HybridFileField label="แนบไฟล์ประกาศและคำสั่งที่ลงนามแล้ว (PDF หรือลิงก์)" value={orderPdfUrl} onChange={setOrderPdfUrl} folderPrefix="staff_center_orders" userId={userId} compact />

          <label className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-xs font-semibold text-blue-950">
            <input type="checkbox" checked={autoProvision} onChange={(e) => setAutoProvision(e.target.checked)} className="h-4 w-4 rounded" />
            <span>สร้างบัญชีล็อกอินระบบรายงานผลอัตโนมัติ (เฉพาะศูนย์ที่ยังไม่มีบัญชี)</span>
          </label>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                เลือกศูนย์เข้าชุดนี้แล้ว {selectedIds.length.toLocaleString('th-TH')} / {allCenters.length.toLocaleString('th-TH')} ศูนย์ที่ผ่านเกณฑ์พร้อมขึ้นทะเบียน
              </span>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <select aria-label="กรองจังหวัดในชุดขึ้นทะเบียน" value={provFilter} onChange={(e) => setProvFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold">
                    <option value="">ทุกจังหวัด</option>
                    {THAI_PROVINCES.map((p) => <option key={p} value={p}>{formatProvinceLabel(p)}</option>)}
                  </select>
                )}
                <button type="button" onClick={toggleAllVisible} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                  <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>สลับเลือกทั้งหมดที่แสดง</span>
                </button>
              </div>
            </div>
            <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              {loadingList ? (
                <p className="py-6 text-center text-xs text-slate-500">กำลังดึงรายชื่อศูนย์ที่พร้อมขึ้นทะเบียนทั้งหมด...</p>
              ) : visibleCenters.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">ไม่มีศูนย์ในคิวรอออกประกาศและคำสั่ง</p>
              ) : (
                visibleCenters.map((c) => (
                  <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:bg-blue-50/50">
                    <input type="checkbox" checked={selectedIds.includes(c.id)} onChange={() => toggleOne(c.id)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                    <span className="font-bold text-blue-700">{c.center_code}</span>
                    <span className="truncate font-medium text-slate-800">{formatThaiArea(c.subdistrict, c.district, c.province)}</span>
                    <span className="ml-auto hidden truncate text-[11px] text-slate-500 sm:inline">{c.name}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
            <button type="submit" disabled={saving || selectedIds.length === 0} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>บันทึกประกาศและคำสั่ง ({selectedIds.length.toLocaleString('th-TH')} ศูนย์)</span>
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
