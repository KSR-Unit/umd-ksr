'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2 } from 'lucide-react';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';
import { useAuth } from '@/context/AuthContext';
import type { StaffCentersSummary } from '@/types/staffCenters';
import { fetchStaffCentersSummary } from '@/services/staffCentersService';
import { OrderBatchWorkspace } from '@/components/staff-centers/OrderBatchWorkspace';
import { SearchToolbar } from '@/components/ui/SearchToolbar';

export default function StaffAmendmentsPage() {
  const { profile } = useAuth();
  const [summary, setSummary] = useState<StaffCentersSummary | null>(null);
  const [tab, setTab] = useState<'amendment' | 'termination'>('amendment');
  const [searchTerm, setSearchTerm] = useState('');
  const [province, setProvince] = useState('');

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('tab') === 'termination') setTab('termination');
  }, []);

  const refreshSummary = useCallback(() => {
    fetchStaffCentersSummary().then(setSummary).catch(() => {});
  }, []);

  useEffect(() => { refreshSummary(); }, [refreshSummary]);

  if (!profile) return null;

  const effectiveProvince = profile.role === 'subadmin' ? profile.province || '' : province;
  const activeCount =
    tab === 'amendment'
      ? (summary?.pendingAmendmentCenters ?? 0)
      : (summary?.pendingTerminationCenters ?? 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">แก้ไขคณะทำงาน & ยุบเลิก</h1>
          <p className="text-sm text-slate-600">
            รวมศูนย์ที่ส่งเข้าคิวจากทะเบียนศูนย์ เพื่อจัดชุดเสนอลงนามออกคำสั่งแก้ไขคณะทำงานหรือยุบ/ยกเลิกศูนย์พร้อมกันหลายศูนย์
          </p>
        </div>
        <Link
          href="/staff-centers"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-xs hover:bg-slate-50"
        >
          <Building2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <span>เลือกศูนย์จากทะเบียนศูนย์</span>
        </Link>
      </div>

      <SearchToolbar
        value={searchTerm}
        onChange={setSearchTerm}
        placeholder="ค้นหาชื่อศูนย์ รหัสศูนย์ ตำบล อำเภอ เลขประกาศ/คำสั่ง..."
        totalCount={activeCount}
        unitLabel="ศูนย์"
      />

      <div
        role="tablist"
        aria-label="ประเภทคำสั่งแก้ไขและยุบเลิก"
        className="tablist-scroller flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'amendment'}
          onClick={() => setTab('amendment')}
          className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'amendment' ? '!bg-blue-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          1. แก้ไขคณะทำงาน
          {typeof summary?.pendingAmendmentCenters === 'number'
            ? ` (${summary.pendingAmendmentCenters.toLocaleString('th-TH')})`
            : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'termination'}
          onClick={() => setTab('termination')}
          className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'termination' ? '!bg-rose-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          2. ยุบ / ยกเลิกศูนย์
          {typeof summary?.pendingTerminationCenters === 'number'
            ? ` (${summary.pendingTerminationCenters.toLocaleString('th-TH')})`
            : ''}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5">
        <span className="px-1.5 text-xs font-semibold text-slate-600">
          {tab === 'amendment'
            ? 'จัดกลุ่มศูนย์ที่รอคำสั่งแก้ไขคณะทำงานใส่ชุดเสนอลงนาม แล้วกรอกเลขคำสั่งแก้ไขครั้งเดียวทั้งชุด'
            : 'จัดกลุ่มศูนย์ที่รอคำสั่งยุบ/ยกเลิกใส่ชุดเสนอลงนาม แล้วกรอกเลขคำสั่งยุติครั้งเดียวทั้งชุด'}
        </span>
        {profile.role === 'admin' && (
          <div className="ml-auto flex items-center gap-2">
            <select
              aria-label="กรองจังหวัด"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
              className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="">ทุกจังหวัด</option>
              {THAI_PROVINCES.map((p) => (
                <option key={p} value={p}>{formatProvinceLabel(p)}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <OrderBatchWorkspace
        batchType={tab}
        province={effectiveProvince}
        searchTerm={searchTerm}
        isAdmin={profile.role === 'admin'}
        userId={profile.id}
        onChanged={refreshSummary}
      />
    </div>
  );
}
