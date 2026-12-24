'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FilePlus2, MapPin, Phone, ChevronRight, Download, Loader2, List, Layers } from 'lucide-react';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';
import { useAuth } from '@/context/AuthContext';
import type { MasterCenter, StaffCentersSummary } from '@/types/staffCenters';
import { fetchMasterCentersPage, fetchStaffCentersSummary } from '@/services/staffCentersService';
import { fetchAllMasterCentersForExport } from '@/services/staffCentersExportService';
import { RegisteredOrdersView } from '@/components/staff-centers/RegisteredOrdersView';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { downloadCsv } from '@/utils/csvHelper';

const PAGE_SIZE_OPTIONS = [20, 30, 50, 100] as const;

export default function StaffCentersPage() {
  const router = useRouter();
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [summary, setSummary] = useState<StaffCentersSummary | null>(null);
  const [rows, setRows] = useState<MasterCenter[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [searchTerm, setSearchTerm] = useState('');
  const [province, setProvince] = useState('');
  const [mainTab, setMainTab] = useState<'registered' | 'terminated'>('registered');
  const [tabReady, setTabReady] = useState(false);
  const [registeredViewMode, setRegisteredViewMode] = useState<'list' | 'orders'>('list');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const loadSeqRef = useRef(0);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const st = sp.get('status');
    if (st === 'pending') { router.replace('/staff-centers/establishment'); return; }
    if (st === 'ready') { router.replace('/staff-centers/establishment?tab=ready'); return; }
    if (st === 'pending_amendment') { router.replace('/staff-centers/amendments'); return; }
    if (st === 'pending_extension') { router.replace('/staff-centers/extensions?tab=queue'); return; }
    if (st === 'pending_termination') { router.replace('/staff-centers/amendments?tab=termination'); return; }
    if (st === 'terminated') setMainTab('terminated');
    setTabReady(true);
  }, [router]);

  const effectiveProvince = profile?.role === 'subadmin' ? profile.province || '' : province;
  const usesOrdersGrouped = mainTab === 'registered' && registeredViewMode === 'orders';

  useEffect(() => {
    fetchStaffCentersSummary().then(setSummary).catch(() => {});
  }, []);

  const loadCenters = useCallback(async () => {
    if (!tabReady || usesOrdersGrouped) return;
    const reqId = ++loadSeqRef.current;
    setLoading(true);
    try {
      const res = await fetchMasterCentersPage({
        page,
        pageSize,
        search: searchTerm,
        province: effectiveProvince,
        statusFilter: mainTab,
      });
      if (reqId !== loadSeqRef.current) return;
      setRows(res.rows);
      setTotalItems(res.count);
    } catch (err: unknown) {
      if (reqId !== loadSeqRef.current) return;
      toast(err instanceof Error ? err.message : 'โหลดทะเบียนศูนย์ไม่สำเร็จ', 'error');
    } finally {
      if (reqId === loadSeqRef.current) setLoading(false);
    }
  }, [tabReady, usesOrdersGrouped, page, pageSize, searchTerm, effectiveProvince, mainTab, toast]);

  useEffect(() => { loadCenters(); }, [loadCenters]);

  if (!profile) return null;

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const allRows = await fetchAllMasterCentersForExport({
        search: searchTerm,
        province: effectiveProvince,
        statusFilter: mainTab,
      });
      downloadCsv(
        `ทะเบียนศูนย์_${mainTab}_${new Date().toISOString().slice(0, 10)}.csv`,
        ['รหัสศูนย์', 'เลขเจ้าของเรื่อง', 'ชื่อศูนย์', 'ตำบล/แขวง', 'อำเภอ/เขต', 'จังหวัด', 'เบอร์โทรศัพท์', 'สถานะ', 'ประกาศครั้งที่', 'ปี พ.ศ.'],
        allRows.map((c) => [
          c.center_code, c.owner_ref_code || '', c.name, c.subdistrict || '', c.district || '', c.province || '',
          c.phone || '', c.status || '', c.order_no && !String(c.order_no).startsWith('-') ? c.order_no : '', c.order_year || '',
        ])
      );
      toast(`ส่งออกข้อมูลครบ ${allRows.length.toLocaleString('th-TH')} ศูนย์เรียบร้อยแล้ว`);
    } catch {
      toast('ส่งออกไฟล์ไม่สำเร็จ', 'error');
    } finally {
      setExporting(false);
    }
  };

  const toolbarCount = usesOrdersGrouped ? (summary?.activeCenters ?? 0) : totalItems;

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ศูนย์ที่ขึ้นทะเบียนแล้ว</h1>
          <p className="text-sm text-slate-600">
            ทะเบียนศูนย์ที่ออกประกาศขึ้นทะเบียนแล้ว เปิดแฟ้มศูนย์เพื่อส่งเข้าคิวแก้ไขคณะทำงาน ต่อวาระ ประเมินประจำปี หรือยุบเลิกศูนย์
          </p>
        </div>
        <Link
          href="/staff-centers/establishment"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-blue-700"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          <span>ไปหน้าขอตั้งศูนย์ใหม่</span>
        </Link>
      </div>

      <SearchToolbar
        value={searchTerm}
        onChange={(v) => { setSearchTerm(v); setPage(1); }}
        placeholder="ค้นหาชื่อศูนย์ รหัสศูนย์ ตำบล อำเภอ เลขประกาศ/คำสั่ง..."
        totalCount={toolbarCount}
        unitLabel="ศูนย์"
      />

      <div role="tablist" aria-label="สถานะศูนย์ที่ขึ้นทะเบียน" className="tablist-scroller flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2">
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'registered'}
          onClick={() => { setMainTab('registered'); setPage(1); }}
          className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${mainTab === 'registered' ? '!bg-blue-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'}`}
        >
          1. เปิดดำเนินการ{typeof summary?.activeCenters === 'number' ? ` (${summary.activeCenters.toLocaleString('th-TH')})` : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'terminated'}
          onClick={() => { setMainTab('terminated'); setPage(1); }}
          className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${mainTab === 'terminated' ? '!bg-blue-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'}`}
        >
          2. ยุติแล้ว{typeof summary?.terminatedCenters === 'number' ? ` (${summary.terminatedCenters.toLocaleString('th-TH')})` : ''}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {mainTab === 'registered' && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button type="button" onClick={() => { setRegisteredViewMode('list'); setPage(1); }} className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold transition ${registeredViewMode === 'list' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                <List className="h-3.5 w-3.5" /><span>รายศูนย์</span>
              </button>
              <button type="button" onClick={() => { setRegisteredViewMode('orders'); setPage(1); }} className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold transition ${registeredViewMode === 'orders' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>
                <Layers className="h-3.5 w-3.5" /><span>ชุดประกาศ/คำสั่ง</span>
              </button>
            </div>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {profile.role === 'admin' && (
            <select aria-label="กรองจังหวัด" value={province} onChange={(e) => { setProvince(e.target.value); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
              <option value="">ทุกจังหวัด</option>
              {THAI_PROVINCES.map((p) => <option key={p} value={p}>{formatProvinceLabel(p)}</option>)}
            </select>
          )}
          {!usesOrdersGrouped && (
            <>
              <select aria-label="จำนวนรายการต่อหน้า" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800">
                {PAGE_SIZE_OPTIONS.map((n) => <option key={n} value={n}>หน้าละ {n}</option>)}
              </select>
              <button type="button" disabled={exporting || totalItems === 0} onClick={handleExportCsv} title="ส่งออก CSV" aria-label="ส่งออก CSV" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-blue-600 hover:bg-slate-50 disabled:opacity-50">
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
              </button>
            </>
          )}
        </div>
      </div>

      {usesOrdersGrouped ? (
        <RegisteredOrdersView province={effectiveProvince} searchTerm={searchTerm} isAdmin={profile.role === 'admin'} isSubadmin={profile.role === 'subadmin'} />
      ) : loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดทะเบียนศูนย์ที่ขึ้นทะเบียนแล้ว..." />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {rows.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">ยังไม่มีรายการตามเงื่อนไขที่เลือก</div>
            ) : rows.map((c) => {
              const terminated = mainTab === 'terminated';
              const validOrderNo = !terminated && c.order_no && !String(c.order_no).trim().startsWith('-') ? c.order_no.trim() : '';
              return (
                <Link key={c.id} href={`/staff-centers/${c.id}`} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-400">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-blue-700">{c.center_code}</span>
                        <h2 className="text-base font-bold text-slate-900">{formatThaiArea(c.subdistrict, c.district, c.province)}</h2>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${terminated ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                        {terminated ? 'ยุติแล้ว' : 'เปิดดำเนินการ'}
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{c.name}</span></p>
                    {!terminated && (c.has_pending_amendment || c.has_pending_extension || c.has_pending_termination) && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {c.has_pending_amendment && <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">รอคำสั่งแก้ไข</span>}
                        {c.has_pending_extension && <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-900">รอคำสั่งต่อวาระ</span>}
                        {c.has_pending_termination && <span className="rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-900">รอคำสั่งยุบเลิก</span>}
                      </div>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" />{c.phone || '-'}
                      {validOrderNo ? ` • ประกาศครั้งที่ ${validOrderNo}/${c.order_year || '-'}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-blue-700">จัดการแฟ้มศูนย์ <ChevronRight className="h-4 w-4" /></span>
                  </div>
                </Link>
              );
            })}
          </div>
          <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(totalItems / pageSize))} onChange={setPage} />
        </>
      )}
    </div>
  );
}
