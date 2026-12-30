'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, RefreshCw, CheckCircle2, AlertTriangle, Clock, Download } from 'lucide-react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { fetchCenterTrackingList } from '@/services/trackingService';
import type { CenterTrackingItem } from '@/types/domain';
import { THAI_MONTHS } from '@/utils/formatters';
import { TrackingCenterGrid } from '@/components/tracking/TrackingCenterGrid';
import { useFeedback } from '@/components/ui/ToastProvider';

export default function TrackingPage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const prevMonthDate = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
  const [month, setMonth] = useState(String(prevMonthDate.getMonth() + 1));
  const [year, setYear] = useState(String(prevMonthDate.getFullYear() + 543));
  const [statusFilter, setStatusFilter] = useState<'all' | 'red' | 'yellow' | 'green'>('all');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [centers, setCenters] = useState<CenterTrackingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const currentYearBE = new Date().getFullYear() + 543;
  const yearOptions = Array.from({ length: 4 }, (_, i) => String(currentYearBE - i));

  const loadTracking = useCallback(async () => {
    if (!profile || profile.role === 'user') return;
    setLoading(true);
    try {
      const list = await fetchCenterTrackingList(parseInt(month, 10), parseInt(year, 10));
      setCenters(list);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err && typeof (err as { message?: unknown }).message === 'string'
            ? (err as { message: string }).message
            : 'โหลดข้อมูลติดตามไม่สำเร็จ';
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, month, year, toast]);

  useEffect(() => {
    loadTracking();
  }, [loadTracking]);

  const roleScopedCenters = useMemo(
    () =>
      profile?.role === 'subadmin' && profile.province
        ? centers.filter((c) => c.province === profile.province)
        : centers,
    [centers, profile?.role, profile?.province]
  );

  const provinces = useMemo(() => {
    const s = new Set(roleScopedCenters.map((c) => c.province).filter((p) => p && p !== '-'));
    return [...s].sort((a, b) => a.localeCompare(b, 'th'));
  }, [roleScopedCenters]);

  const scopedByProvince = useMemo(
    () => (provinceFilter ? roleScopedCenters.filter((c) => c.province === provinceFilter) : roleScopedCenters),
    [roleScopedCenters, provinceFilter]
  );

  const districts = useMemo(() => {
    const s = new Set(scopedByProvince.map((c) => c.district).filter((d) => d && d !== '-'));
    return [...s].sort((a, b) => a.localeCompare(b, 'th'));
  }, [scopedByProvince]);

  const scoped = useMemo(
    () => (districtFilter ? scopedByProvince.filter((c) => c.district === districtFilter) : scopedByProvince),
    [scopedByProvince, districtFilter]
  );

  const counts = useMemo(() => {
    let green = 0, yellow = 0, red = 0;
    for (const c of scoped) {
      if (c.status === 'green') green++;
      else if (c.status === 'yellow') yellow++;
      else red++;
    }
    return { green, yellow, red };
  }, [scoped]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scoped.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.unit_code.toLowerCase().includes(q) ||
        c.province.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q)
      );
    });
  }, [scoped, statusFilter, searchTerm]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const effProv = profile?.role === 'subadmin' && profile.province ? profile.province : provinceFilter;
      const params = new URLSearchParams({
        month,
        year,
        province: effProv,
        district: districtFilter,
        status: statusFilter,
      });
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) {
        toast('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 'error');
        return;
      }
      const res = await fetch(`/api/tracking/export-centers?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || 'ส่งออกข้อมูลไม่สำเร็จ', 'error');
        return;
      }
      const exportRows: any[] = json.rows || [];
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

      const headers = [
        'ลำดับ', 'รหัสศูนย์', 'ชื่อศูนย์', 'จังหวัด', 'อำเภอ/เขต', 'ตำบล/แขวง',
        'เบอร์โทรศัพท์', 'สถานะการส่งรายงาน', 'จำนวนรายงานรวม',
        'คดีตกลงกันได้ (เรื่อง)', 'คดีตกลงกันไม่ได้ (เรื่อง)',
      ];
      const rows = exportRows.map((c, idx) =>
        [
          idx + 1, c.center_code, c.name, c.province, c.district, c.subdistrict,
          c.phone, c.statusLabel, c.reportCount, c.successCount, c.failCount,
        ].map(esc).join(',')
      );

      const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `รายงานติดตามศูนย์_${THAI_MONTHS[parseInt(month, 10) - 1]}_${year}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast('ส่งออกไฟล์ Excel / CSV เรียบร้อยแล้ว');
    } catch {
      toast('ส่งออกข้อมูลไม่สำเร็จ', 'error');
    } finally {
      setExporting(false);
    }
  };

  if (!profile || profile.role === 'user') {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm font-semibold text-red-800">
        หน้านี้สำหรับเจ้าหน้าที่จังหวัดและผู้ดูแลระบบเท่านั้น
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ติดตามการส่งรายงานประจำเดือน</h1>
          <p className="text-sm text-slate-600">ประจำเดือน{THAI_MONTHS[parseInt(month, 10) - 1]} {year}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleExportCsv} disabled={exporting || loading} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60">
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{exporting ? 'กำลังส่งออก...' : 'ส่งออก Excel / CSV'}</span>
          </button>
          <button type="button" onClick={loadTracking} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>รีเฟรชข้อมูล</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <button type="button" onClick={() => setStatusFilter((s) => (s === 'red' ? 'all' : 'red'))} className={`rounded-2xl border p-3.5 text-left transition ${statusFilter === 'red' ? 'border-red-600 bg-red-50 ring-2 ring-red-200' : 'border-slate-200 bg-white'}`}>
          <div className="flex items-center gap-1.5 text-xs font-bold text-red-700"><Clock className="h-4 w-4 shrink-0" aria-hidden="true" /><span>ยังไม่รายงาน</span></div>
          <p className="mt-1.5 text-xl font-bold text-slate-900 sm:text-2xl">{counts.red.toLocaleString('th-TH')}</p>
        </button>
        <button type="button" onClick={() => setStatusFilter((s) => (s === 'yellow' ? 'all' : 'yellow'))} className={`rounded-2xl border p-3.5 text-left transition ${statusFilter === 'yellow' ? 'border-amber-600 bg-amber-50 ring-2 ring-amber-200' : 'border-slate-200 bg-white'}`}>
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /><span>ไม่มีผลงาน</span></div>
          <p className="mt-1.5 text-xl font-bold text-slate-900 sm:text-2xl">{counts.yellow.toLocaleString('th-TH')}</p>
        </button>
        <button type="button" onClick={() => setStatusFilter((s) => (s === 'green' ? 'all' : 'green'))} className={`rounded-2xl border p-3.5 text-left transition ${statusFilter === 'green' ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200' : 'border-slate-200 bg-white'}`}>
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /><span>มีผลงานแล้ว</span></div>
          <p className="mt-1.5 text-xl font-bold text-slate-900 sm:text-2xl">{counts.green.toLocaleString('th-TH')}</p>
        </button>
      </div>

      <search aria-label="กรองและค้นหาศูนย์ไกล่เกลี่ย">
        <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 sm:grid-cols-12">
          <div className="relative sm:col-span-5">
            <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
            <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="ค้นหาชื่อศูนย์ รหัส อำเภอ..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-base text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none" />
          </div>
          {profile.role === 'admin' && (
            <select aria-label="กรองจังหวัด" value={provinceFilter} onChange={(e) => { setProvinceFilter(e.target.value); setDistrictFilter(''); }} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 sm:col-span-2">
              <option value="">ทุกจังหวัด ({provinces.length})</option>
              {provinces.map((p) => <option key={p} value={p}>จ.{p}</option>)}
            </select>
          )}
          <select aria-label="กรองอำเภอ" value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)} className={`rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 ${profile.role === 'admin' ? 'sm:col-span-2' : 'sm:col-span-3'}`}>
            <option value="">ทุกอำเภอ ({districts.length})</option>
            {districts.map((d) => <option key={d} value={d}>อ.{d}</option>)}
          </select>
          <select aria-label="เลือกเดือน" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 sm:col-span-2">
            {THAI_MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
          </select>
          <select aria-label="เลือกปี" value={year} onChange={(e) => setYear(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 sm:col-span-1">
            {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </search>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังตรวจสอบสถานะการรายงานรายศูนย์..." />
      ) : (
        <TrackingCenterGrid items={filtered} />
      )}
    </div>
  );
}
