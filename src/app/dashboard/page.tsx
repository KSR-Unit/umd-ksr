'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Scale, Users, Megaphone, HandCoins, ClipboardCheck, ChevronRight } from 'lucide-react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useAuth } from '@/context/AuthContext';
import { useDashboardHeader } from '@/context/DashboardHeaderContext';
import { fetchDashboardSummary } from '@/services/dashboardService';
import type { DashboardSummary } from '@/types/domain';
import { THAI_MONTHS } from '@/utils/formatters';
import { ZeroReportBanner } from '@/components/dashboard/ZeroReportBanner';
import { DashboardStatsGrid } from '@/components/dashboard/DashboardStatsGrid';

const QUICK_ACTIONS = [
  { label: 'บันทึกคดี พ.ร.บ. 2562', href: '/dashboard/ems-reports', icon: Scale, color: 'bg-blue-600 text-white' },
  { label: 'บันทึกการประชุม', href: '/dashboard/meetings', icon: Users, color: 'bg-indigo-600 text-white' },
  { label: 'บันทึกกิจกรรมชุมชน', href: '/dashboard/activities', icon: Megaphone, color: 'bg-amber-600 text-white' },
  { label: 'ยื่นขอเงินกองทุนฯ', href: '/dashboard/justice-fund', icon: HandCoins, color: 'bg-emerald-600 text-white' },
];

export default function DashboardPage() {
  const { profile } = useAuth();
  const currentYearBE = new Date().getFullYear() + 543;
  const [filterMonth, setFilterMonth] = useState('');
  const [filterYear, setFilterYear] = useState(String(currentYearBE));
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const yearOptions = Array.from({ length: 5 }, (_, i) => String(currentYearBE - i + 1));

  const loadData = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const res = await fetchDashboardSummary(profile, filterMonth, filterYear);
      setSummary(res);
    } finally {
      setLoading(false);
    }
  }, [profile, filterMonth, filterYear]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useDashboardHeader(
    {
      title: 'ภาพรวมการดำเนินงาน',
      subtitle: 'สรุปสถิติผลงานและสถานะการรายงานของศูนย์ไกล่เกลี่ย',
      actions: (
        <search aria-label="กรองช่วงเวลาสถิติ" className="flex items-center gap-2">
          <select
            aria-label="เลือกเดือน"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 sm:text-sm"
          >
            <option value="">ทุกเดือน</option>
            {THAI_MONTHS.map((m, idx) => (
              <option key={m} value={String(idx + 1)}>{m}</option>
            ))}
          </select>
          <select
            aria-label="เลือกปี พ.ศ."
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 sm:text-sm"
          >
            <option value="">ทุกปี พ.ศ.</option>
            {yearOptions.map((y) => (
              <option key={y} value={y}>พ.ศ. {y}</option>
            ))}
          </select>
        </search>
      ),
    },
    [filterMonth, filterYear]
  );

  if (!profile) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ภาพรวมการดำเนินงาน</h1>
          <p className="text-sm text-slate-600">สรุปสถิติผลงานและสถานะการรายงานของศูนย์ไกล่เกลี่ย</p>
        </div>

        <search aria-label="กรองช่วงเวลาสถิติ">
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <select
              aria-label="เลือกเดือน"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
            >
              <option value="">ทุกเดือน</option>
              {THAI_MONTHS.map((m, idx) => (
                <option key={m} value={String(idx + 1)}>{m}</option>
              ))}
            </select>

            <select
              aria-label="เลือกปี พ.ศ."
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
            >
              <option value="">ทุกปี พ.ศ.</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>พ.ศ. {y}</option>
              ))}
            </select>
          </div>
        </search>
      </div>

      {(profile.role === 'admin' || profile.role === 'subadmin') && (
        <Link
          href="/dashboard/tracking"
          className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-blue-950 transition hover:bg-blue-100/70"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
              <ClipboardCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-base font-bold">ตรวจสอบการส่งรายงานประจำเดือนของศูนย์ในสังกัด</p>
              <p className="text-xs text-blue-800">ดูรายชื่อศูนย์ที่ส่งแล้ว แจ้งไม่มีผลงาน และโทรติดตามศูนย์ที่ยังไม่ส่งได้ทันที</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
        </Link>
      )}

      <section aria-label="ทางลัดบันทึกข้อมูล">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {QUICK_ACTIONS.map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.href}
                href={act.href}
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-blue-300 hover:shadow-md"
              >
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${act.color}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="text-sm font-bold text-slate-800 leading-snug">{act.label}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {loading || !summary ? (
        <RlpdLoadingIndicator message="กำลังประมวลผลข้อมูลสถิติจริง..." />
      ) : (
        <>
          {!filterMonth && (
            <ZeroReportBanner profile={profile} summary={summary} onSubmitted={loadData} />
          )}
          <DashboardStatsGrid summary={summary} />
        </>
      )}
    </div>
  );
}
