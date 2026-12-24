'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2 } from 'lucide-react';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';
import { useAuth } from '@/context/AuthContext';
import type { StaffCentersSummary } from '@/types/staffCenters';
import { fetchStaffCentersSummary } from '@/services/staffCentersService';
import { OrderBatchWorkspace } from '@/components/staff-centers/OrderBatchWorkspace';
import { ExpiringExtensionsAlertList } from '@/components/staff-centers/ExpiringExtensionsAlertList';
import { SearchToolbar } from '@/components/ui/SearchToolbar';

export default function StaffExtensionsPage() {
  const { profile } = useAuth();
  const [summary, setSummary] = useState<StaffCentersSummary | null>(null);
  const [tab, setTab] = useState<'alerts' | 'queue'>('alerts');
  const [searchTerm, setSearchTerm] = useState('');
  const [province, setProvince] = useState('');
  const [alertCounts, setAlertCounts] = useState<{ expiring90d: number; pastDue: number } | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('tab') === 'queue') setTab('queue');
  }, []);

  const refreshSummary = useCallback(() => {
    fetchStaffCentersSummary().then(setSummary).catch(() => {});
  }, []);

  useEffect(() => { refreshSummary(); }, [refreshSummary]);

  const handleCountsLoaded = useCallback((counts: { expiring90d: number; pastDue: number }) => {
    setAlertCounts(counts);
  }, []);

  if (!profile) return null;

  const effectiveProvince = profile.role === 'subadmin' ? profile.province || '' : province;
  const toolbarCount =
    tab === 'queue'
      ? (summary?.pendingExtensionCenters ?? 0)
      : (alertCounts?.expiring90d ?? 0) + (alertCounts?.pastDue ?? 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ต่อวาระคณะทำงาน</h1>
          <p className="text-sm text-slate-600">
            แจ้งเตือนศูนย์ใกล้ครบวาระภายใน 90 วันและเลยกำหนดอัตโนมัติ คัดกรองรายชื่อเข้าคิว และจัดชุดเสนอลงนามคำสั่งต่อวาระ
          </p>
        </div>
        <Link
          href="/staff-centers"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-xs hover:bg-slate-50"
        >
          <Building2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <span>ทะเบียนศูนย์ที่ขึ้นทะเบียนแล้ว</span>
        </Link>
      </div>

      <SearchToolbar
        value={searchTerm}
        onChange={setSearchTerm}
        placeholder="ค้นหาชื่อศูนย์ รหัสศูนย์ ตำบล อำเภอ..."
        totalCount={toolbarCount}
        unitLabel="ศูนย์"
      />

      <div
        role="tablist"
        aria-label="ขั้นตอนการต่อวาระคณะทำงาน"
        className="tablist-scroller flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'alerts'}
          onClick={() => setTab('alerts')}
          className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'alerts' ? '!bg-amber-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          1. แจ้งเตือนใกล้ครบวาระ 90 วัน / เลยกำหนด
          {alertCounts ? ` (${alertCounts.expiring90d.toLocaleString('th-TH')} / ${alertCounts.pastDue.toLocaleString('th-TH')})` : ''}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'queue'}
          onClick={() => setTab('queue')}
          className={`min-h-10 shrink-0 rounded-xl px-4 py-2 text-xs font-bold transition ${
            tab === 'queue' ? '!bg-emerald-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          2. คิวพร้อมออกคำสั่งต่อวาระ
          {typeof summary?.pendingExtensionCenters === 'number'
            ? ` (${summary.pendingExtensionCenters.toLocaleString('th-TH')})`
            : ''}
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5">
        <span className="px-1.5 text-xs font-semibold text-slate-600">
          {tab === 'alerts'
            ? 'ศูนย์ที่ครบกำหนดวาระภายใน 90 วันจะแสดงอัตโนมัติ กด "ต่อชุดเดิม" เพื่อส่งเข้าคิวทันที หรือ "คัดกรองรายชื่อ" เพื่อปรับเปลี่ยนคณะทำงานก่อนต่อวาระ'
            : 'จัดกลุ่มศูนย์ที่ผ่านการคัดกรองรายชื่อแล้วใส่ชุดเสนอลงนาม แล้วกรอกเลขคำสั่งต่อวาระครั้งเดียวทั้งชุด'}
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

      {tab === 'alerts' ? (
        <ExpiringExtensionsAlertList
          province={effectiveProvince}
          searchTerm={searchTerm}
          onQueued={refreshSummary}
          onCountsLoaded={handleCountsLoaded}
        />
      ) : (
        <OrderBatchWorkspace
          batchType="extension"
          province={effectiveProvince}
          searchTerm={searchTerm}
          isAdmin={profile.role === 'admin'}
          userId={profile.id}
          onChanged={refreshSummary}
        />
      )}
    </div>
  );
}
