'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, MapPin, Phone, ChevronRight, Download, Loader2, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';
import { isPendingCenterStatus } from '@/config/centerStandards';
import { useAuth } from '@/context/AuthContext';
import { isSuperAdminProfile } from '@/types/domain';
import type { MasterCenter, StaffCentersSummary } from '@/types/staffCenters';
import {
  fetchMasterCentersPage,
  fetchStaffCentersSummary,
  saveMasterCenter,
  type CenterListStatusFilter,
} from '@/services/staffCentersService';
import { fetchAllMasterCentersForExport } from '@/services/staffCentersExportService';
import { CenterFormModal } from '@/components/staff-centers/CenterFormModal';
import { OrderBatchWorkspace } from '@/components/staff-centers/OrderBatchWorkspace';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { downloadCsv } from '@/utils/csvHelper';

const PAGE_SIZE_OPTIONS = [20, 30, 50, 100] as const;

export default function StaffEstablishmentPage() {
  const router = useRouter();
  const { profile } = useAuth();
  const { toast, confirm } = useFeedback();

  const [summary, setSummary] = useState<StaffCentersSummary | null>(null);
  const [rows, setRows] = useState<MasterCenter[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [searchTerm, setSearchTerm] = useState('');
  const [province, setProvince] = useState('');
  const [tab, setTab] = useState<'pending' | 'ready'>('pending');
  const [tabReady, setTabReady] = useState(false);
  const [pendingSubStep, setPendingSubStep] = useState<'all' | 'step1' | 'step2'>('all');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('tab') === 'ready') setTab('ready');
    setTabReady(true);
  }, []);

  const effectiveProvince = profile?.role === 'subadmin' ? profile.province || '' : province;
  const queryStatusFilter: CenterListStatusFilter =
    pendingSubStep === 'step1' ? 'pending_step1' : pendingSubStep === 'step2' ? 'pending_step2' : 'pending';

  const refreshSummary = useCallback(() => {
    fetchStaffCentersSummary().then(setSummary).catch(() => {});
  }, []);

  useEffect(() => { refreshSummary(); }, [refreshSummary]);

  const loadPending = useCallback(async () => {
    if (!tabReady || tab !== 'pending') return;
    const reqId = ++loadSeqRef.current;
    setLoading(true);
    try {
      const res = await fetchMasterCentersPage({
        page,
        pageSize,
        search: searchTerm,
        province: effectiveProvince,
        statusFilter: queryStatusFilter,
      });
      if (reqId !== loadSeqRef.current) return;
      setRows(res.rows);
      setTotalItems(res.count);
    } catch (err: unknown) {
      if (reqId !== loadSeqRef.current) return;
      toast(err instanceof Error ? err.message : 'โหลดรายการคำร้องไม่สำเร็จ', 'error');
    } finally {
      if (reqId === loadSeqRef.current) setLoading(false);
    }
  }, [tabReady, tab, page, pageSize, searchTerm, effectiveProvince, queryStatusFilter, toast]);

  useEffect(() => { loadPending(); }, [loadPending]);

  if (!profile) return null;

  const handleSaveNew = async (payload: Partial<MasterCenter>) => {
    const saved = await saveMasterCenter(payload);
    toast('บันทึกคำร้องตั้งศูนย์ใหม่แล้ว กรุณากรอกและตรวจสอบคณะทำงานในลำดับถัดไป');
    refreshSummary();
    router.push(`/staff-centers/${saved.id}?tab=committees`);
  };

  const handleDeletePendingCenter = async (e: React.MouseEvent, c: MasterCenter) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await confirm({
      title: 'ยืนยันลบคำร้องตั้งศูนย์',
      message: `ต้องการลบคำร้อง "${c.name}" (${c.center_code}) และข้อมูลคณะทำงานที่กรอกค้างไว้ทั้งหมดออกจากระบบถาวรใช่หรือไม่?`,
      confirmLabel: 'ลบคำร้องและข้อมูลที่ผูกทั้งหมด',
    });
    if (!ok) return;
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/delete-center', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify({ action: 'delete_center', centerId: c.id }),
      });
      const json = await res.json();
      if (!res.ok) { toast(json.error || 'ลบคำร้องไม่สำเร็จ', 'error'); return; }
      toast(json.summary || 'ลบคำร้องเรียบร้อยแล้ว');
      loadPending();
      refreshSummary();
    } catch {
      toast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error');
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const allRows = await fetchAllMasterCentersForExport({ search: searchTerm, province: effectiveProvince, statusFilter: queryStatusFilter });
      downloadCsv(
        `คำร้องตั้งศูนย์ใหม่_${new Date().toISOString().slice(0, 10)}.csv`,
        ['รหัสศูนย์', 'เลขเจ้าของเรื่อง', 'ชื่อศูนย์', 'ตำบล/แขวง', 'อำเภอ/เขต', 'จังหวัด', 'เบอร์โทรศัพท์', 'สถานะ'],
        allRows.map((c) => [c.center_code, c.owner_ref_code || '', c.name, c.subdistrict || '', c.district || '', c.province || '', c.phone || '', c.status || ''])
      );
      toast(`ส่งออกข้อมูลครบ ${allRows.length.toLocaleString('th-TH')} ศูนย์เรียบร้อยแล้ว`);
    } catch {
      toast('ส่งออกไฟล์ไม่สำเร็จ', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ขอตั้งศูนย์ใหม่</h1>
          <p className="text-sm text-slate-600">รับคำขอ → ตรวจคณะทำงาน → ประเมินตั้งศูนย์ → จัดชุดเสนอลงนามออกประกาศและคำสั่งตั้งศูนย์</p>
        </div>
        <button type="button" onClick={() => setModalOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-blue-700">
          <Plus className="h-5 w-5" aria-hidden="true" /><span>รับคำร้องตั้งศูนย์ใหม่</span>
        </button>
      </div>

      <SearchToolbar value={searchTerm} onChange={(v) => { setSearchTerm(v); setPage(1); }} placeholder="ค้นหาชื่อศูนย์ รหัสศูนย์ ตำบล อำเภอ..." totalCount={tab === 'ready' ? (summary?.readyCenters ?? 0) : totalItems} unitLabel="ศูนย์" />

      <div role="tablist" aria-label="ขั้นตอนการขอตั้งศูนย์ใหม่" className="tablist-scroller flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2">
        <button type="button" role="tab" aria-selected={tab === 'pending'} onClick={() => { setTab('pending'); setPage(1); }} className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${tab === 'pending' ? '!bg-blue-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'}`}>
          1. รับคำขอ & ตรวจตั้ง{typeof summary?.pendingCenters === 'number' ? ` (${summary.pendingCenters.toLocaleString('th-TH')})` : ''}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'ready'} onClick={() => { setTab('ready'); setPage(1); }} className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${tab === 'ready' ? '!bg-blue-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'}`}>
          2. รอออกประกาศ/คำสั่งตั้งศูนย์{typeof summary?.readyCenters === 'number' ? ` (${summary.readyCenters.toLocaleString('th-TH')})` : ''}
        </button>
      </div>

      {tab === 'pending' && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 text-xs">
          <span className="font-bold text-slate-800">กรองตามลำดับงานก่อนตั้งศูนย์:</span>
          {([
            { key: 'all', label: `ทั้งหมด (${(summary?.pendingCenters ?? 0).toLocaleString('th-TH')})` },
            { key: 'step1', label: `ขั้นที่ 1 รอตรวจคณะทำงาน (${(summary?.pendingStep1Centers ?? 0).toLocaleString('th-TH')})` },
            { key: 'step2', label: `ขั้นที่ 2 ตรวจผ่านแล้ว • รอประเมินตั้งศูนย์ (${(summary?.pendingStep2Centers ?? 0).toLocaleString('th-TH')})` },
          ] as const).map((sub) => (
            <button key={sub.key} type="button" onClick={() => { setPendingSubStep(sub.key); setPage(1); }} className={`min-h-9 rounded-lg px-3 py-1.5 font-bold transition ${pendingSubStep === sub.key ? 'bg-blue-700 text-white' : 'border border-blue-200 bg-white text-slate-700 hover:bg-blue-50'}`}>
              {sub.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5">
        <span className="px-1.5 text-xs font-semibold text-slate-600">
          {tab === 'ready'
            ? 'จัดกลุ่มศูนย์พร้อมขึ้นทะเบียนใส่ชุดเสนอลงนามแยกตามรอบ แล้วกดกรอกเลขประกาศ/คำสั่งปิดทีละชุด'
            : 'กดเปิดแฟ้มศูนย์เพื่อกรอก/ตรวจคณะทำงานและบันทึกผลประเมินตั้งศูนย์'}
        </span>
        <div className="ml-auto flex items-center gap-2">
          {profile.role === 'admin' && (
            <select aria-label="กรองจังหวัด" value={province} onChange={(e) => { setProvince(e.target.value); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
              <option value="">ทุกจังหวัด</option>
              {THAI_PROVINCES.map((p) => <option key={p} value={p}>{formatProvinceLabel(p)}</option>)}
            </select>
          )}
          {tab === 'pending' && (
            <>
              <select aria-label="จำนวนรายการต่อหน้า" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
                {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>หน้าละ {n}</option>)}
              </select>
              <button type="button" disabled={exporting || totalItems === 0} onClick={handleExportCsv} title="ส่งออก CSV" aria-label="ส่งออก CSV" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-blue-600 hover:bg-slate-50 disabled:opacity-50">
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              </button>
            </>
          )}
        </div>
      </div>

      {tab === 'ready' ? (
        <OrderBatchWorkspace batchType="establishment" province={effectiveProvince} searchTerm={searchTerm} isAdmin={profile.role === 'admin'} userId={profile.id} onChanged={refreshSummary} />
      ) : loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดรายการคำร้องขอตั้งศูนย์..." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {rows.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">ยังไม่มีรายการตามเงื่อนไขที่เลือก</div>
            ) : rows.map((c) => {
              const step1Passed = Boolean(c.has_qualification && c.committee_verified_at);
              const canQuickDelete = isPendingCenterStatus(c.status) && !step1Passed && !c.has_score && !c.is_score_passed;
              return (
                <Link key={c.id} href={`/staff-centers/${c.id}`} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-400">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-blue-700">{c.center_code}</span>
                        <h2 className="text-base font-bold text-slate-900">{formatThaiArea(c.subdistrict, c.district, c.province)}</h2>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${step1Passed ? 'border-blue-200 bg-blue-50 text-blue-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                        {step1Passed ? 'ขั้นที่ 2 รอประเมินตั้งศูนย์' : 'ขั้นที่ 1 รอตรวจคณะทำงาน'}
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{c.name}</span></p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{c.phone || '-'}</span>
                    <span className="inline-flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-blue-700">จัดการแฟ้มศูนย์ <ChevronRight className="h-4 w-4" /></span>
                      {canQuickDelete && (
                        <button type="button" onClick={(e) => handleDeletePendingCenter(e, c)} title="ลบคำร้องและข้อมูลที่ผูกทั้งหมด" aria-label={`ลบคำร้อง ${c.center_code}`} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100">
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
          <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(totalItems / pageSize))} onChange={setPage} />
        </>
      )}

      <CenterFormModal open={modalOpen} onClose={() => setModalOpen(false)} editing={null} defaultProvince={effectiveProvince} userId={profile.id} isSuperAdmin={isSuperAdminProfile(profile)} onSave={handleSaveNew} />
    </div>
  );
}
