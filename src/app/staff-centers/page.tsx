'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, MapPin, Phone, ChevronRight, Building2, UserCheck, FileCheck2, ShieldOff, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { THAI_PROVINCES } from '@/config/provinces';
import { useAuth } from '@/context/AuthContext';
import type { MasterCenter, StaffCentersSummary } from '@/types/staffCenters';
import { fetchMasterCentersPage, fetchStaffCentersSummary, saveMasterCenter } from '@/services/staffCentersService';
import { CenterFormModal } from '@/components/staff-centers/CenterFormModal';
import { BatchRegisterModal } from '@/components/staff-centers/BatchRegisterModal';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';

const PAGE_SIZE_OPTIONS = [20, 30, 50, 100] as const;

export default function StaffCentersPage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [summary, setSummary] = useState<StaffCentersSummary | null>(null);
  const [rows, setRows] = useState<MasterCenter[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [searchTerm, setSearchTerm] = useState('');
  const [province, setProvince] = useState('');
  const [statusFilter, setStatusFilter] = useState<'pending' | 'ready' | 'registered' | 'terminated'>('pending');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [syncingMsg, setSyncingMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchStaffCentersSummary().then(setSummary).catch(() => {});
  }, []);

  const loadCenters = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMasterCentersPage({ page, pageSize, search: searchTerm, province, statusFilter });
      setRows(res.rows);
      setTotalItems(res.count);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดทะเบียนศูนย์ไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, searchTerm, province, statusFilter, toast]);

  useEffect(() => {
    loadCenters();
  }, [loadCenters]);

  const runSyncWithPolling = async (endpoint: string, label: string) => {
    setSyncingMsg(label);
    try {
      let { data: { session } } = await supabase.auth.getSession();
      if (session?.refresh_token) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        if (refreshed.session) session = refreshed.session;
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session?.access_token || ''}` },
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || 'ส่งคำสั่งซิงค์ไม่สำเร็จ', 'error');
        return;
      }

      // รอให้ GitHub Actions ทำงานเสร็จ (เช็กทุก 5 วินาที สูงสุด 3 นาที)
      for (let i = 0; i < 36; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const stRes = await fetch('/api/staff-centers/sync-status');
        const st = await stRes.json();
        if (st.status === 'completed') {
          if (st.conclusion === 'success') {
            toast('ซิงค์ข้อมูลเสร็จสมบูรณ์แล้ว!');
            loadCenters();
          } else {
            toast(`ซิงค์ไม่สำเร็จ (${st.conclusion || 'error'}) กรุณาตรวจสอบใน GitHub Actions`, 'error');
          }
          return;
        }
      }
      toast('กำลังประมวลผลเบื้องหลังต่อ สามารถตรวจสอบผลได้ใน GitHub Actions', 'info');
    } finally {
      setSyncingMsg(null);
    }
  };

  if (!profile) return null;

  const handleSaveNew = async (payload: Partial<MasterCenter>) => {
    const saved = await saveMasterCenter(payload);
    toast('ขึ้นทะเบียนศูนย์ใหม่เรียบร้อยแล้ว');
    loadCenters();
    fetchStaffCentersSummary().then(setSummary).catch(() => {});
    return saved;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ทะเบียนศูนย์ไกล่เกลี่ยข้อพิพาท</h1>
          <p className="text-sm text-slate-600">จัดการขึ้นทะเบียนศูนย์ คำสั่งจัดตั้ง คณะทำงาน และผลตรวจประเมินมาตรฐาน</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {profile.role === 'admin' && (
            <>
              {process.env.NEXT_PUBLIC_APP_ENV !== 'training' ? (
                <button
                  type="button"
                  disabled={Boolean(syncingMsg)}
                  onClick={() => runSyncWithPolling('/api/staff-centers/sync-sheets', 'กำลังซิงค์ข้อมูลจาก Google Sheets (รอประมาณ 1-2 นาที)...')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 text-blue-600 ${syncingMsg ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>ซิงค์ข้อมูลจาก Google Sheets</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(syncingMsg)}
                  onClick={() => runSyncWithPolling('/api/staff-centers/sync-training', 'กำลังรีเซ็ตและซิงค์ข้อมูลฝั่ง Training (รอประมาณ 1-2 นาที)...')}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-900 shadow-sm hover:bg-amber-100 disabled:opacity-60"
                >
                  <RefreshCw className={`h-4 w-4 text-amber-700 ${syncingMsg ? 'animate-spin' : ''}`} aria-hidden="true" />
                  <span>รีเซ็ต & ซิงค์ Training</span>
                </button>
              )}
            </>
          )}
          <button type="button" onClick={() => setModalOpen(true)} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700">
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span>ขึ้นทะเบียนศูนย์ใหม่</span>
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-bold text-blue-700"><Building2 className="h-4 w-4" aria-hidden="true" /><span>ศูนย์เปิดดำเนินการ</span></div><p className="mt-1.5 text-2xl font-bold text-slate-900">{summary.activeCenters.toLocaleString('th-TH')}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-bold text-emerald-700"><UserCheck className="h-4 w-4" aria-hidden="true" /><span>คณะทำงานทั้งหมด</span></div><p className="mt-1.5 text-2xl font-bold text-slate-900">{summary.totalCommittees.toLocaleString('th-TH')}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-bold text-indigo-700"><FileCheck2 className="h-4 w-4" aria-hidden="true" /><span>ผลประเมินตรวจตั้ง / ประจำปี</span></div><p className="mt-1.5 text-2xl font-bold text-slate-900">{(summary.establishmentAssessments + summary.annualAssessments).toLocaleString('th-TH')}</p></div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center gap-2 text-xs font-bold text-rose-700"><ShieldOff className="h-4 w-4" aria-hidden="true" /><span>ยุบ / ยกเลิกศูนย์</span></div><p className="mt-1.5 text-2xl font-bold text-slate-900">{summary.terminatedCenters.toLocaleString('th-TH')}</p></div>
        </div>
      )}

      <SearchToolbar value={searchTerm} onChange={(v) => { setSearchTerm(v); setPage(1); }} placeholder="ค้นหาชื่อศูนย์ รหัสศูนย์ อำเภอ เลขคำสั่ง..." totalCount={totalItems} unitLabel="ศูนย์" />

      <div role="tablist" aria-label="สถานะศูนย์ไกล่เกลี่ย" className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2">
        {(
          [
            { key: 'pending', label: '1. รอตรวจตั้ง' },
            { key: 'ready', label: '2. พร้อมจัดตั้ง' },
            { key: 'registered', label: '3. ขึ้นทะเบียนแล้ว' },
            { key: 'terminated', label: '4. ยุติ' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.key}
            onClick={() => { setStatusFilter(tab.key); setPage(1); }}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              statusFilter === tab.key
                ? '!bg-blue-600 !text-white shadow-xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        {statusFilter === 'ready' && (
          <button
            type="button"
            onClick={() => setBatchModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
          >
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            <span>เสนอขึ้นทะเบียน</span>
          </button>
        )}
        {profile.role === 'admin' && (
          <select aria-label="กรองจังหวัด" value={province} onChange={(e) => { setProvince(e.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
            <option value="">ทุกจังหวัด</option>
            {THAI_PROVINCES.map((p) => <option key={p} value={p}>จ.{p}</option>)}
          </select>
        )}
        <select
          aria-label="จำนวนรายการต่อหน้า"
          value={pageSize}
          onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
          className="ml-auto rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
        >
          {PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>แสดงหน้าละ {n} ศูนย์</option>
          ))}
        </select>
      </div>

      {(loading || syncingMsg) ? (
        <RlpdLoadingIndicator message={syncingMsg || 'กำลังโหลดทะเบียนศูนย์ไกล่เกลี่ย...'} />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              ไม่พบข้อมูลศูนย์ตามเงื่อนไขที่เลือก
            </div>
          ) : rows.map((c) => {
            const terminated = Boolean(c.termination_order_no?.trim());
            return (
              <Link key={c.id} href={`/staff-centers/${c.id}`} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-400">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-blue-700">{c.center_code}</span>
                      <h2 className="text-base font-bold text-slate-900">
                        {formatThaiArea(c.subdistrict, c.district, c.province)}
                      </h2>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${terminated ? 'border-rose-200 bg-rose-50 text-rose-700' : c.status === 'รอตรวจตั้ง' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
                      {terminated ? 'ยุติ' : c.status || 'ขึ้นทะเบียนแล้ว'}
                    </span>
                  </div>
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">{c.name}</span>
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" aria-hidden="true" />{c.phone || '-'}</span>
                  <span className="inline-flex items-center gap-1 font-bold text-blue-700">จัดการแฟ้มศูนย์ <ChevronRight className="h-4 w-4" aria-hidden="true" /></span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(totalItems / pageSize))} onChange={setPage} />

      <CenterFormModal open={modalOpen} onClose={() => setModalOpen(false)} editing={null} defaultProvince={profile.role === 'subadmin' ? profile.province || '' : ''} userId={profile.id} onSave={async (p) => { await handleSaveNew(p); }} />
      <BatchRegisterModal
        open={batchModalOpen}
        onClose={() => setBatchModalOpen(false)}
        centers={rows}
        onSaved={() => {
          loadCenters();
          fetchStaffCentersSummary().then(setSummary).catch(() => {});
        }}
      />
    </div>
  );
}
