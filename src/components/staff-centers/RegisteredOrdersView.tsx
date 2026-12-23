'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, ChevronRight, FileText, MapPin } from 'lucide-react';
import type { RegisteredOrderGroup } from '@/types/staffCenters';
import { fetchRegisteredOrderGroups } from '@/services/staffCentersService';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { RegisteredOrderDetailPanel } from './RegisteredOrderDetailPanel';

interface Props {
  province: string;
  searchTerm: string;
  isAdmin: boolean;
  isSubadmin: boolean;
}

export function RegisteredOrdersView({ province, searchTerm, isAdmin, isSubadmin }: Props) {
  const { toast } = useFeedback();
  const [year, setYear] = useState('');
  const [years, setYears] = useState<string[]>([]);
  const [groups, setGroups] = useState<RegisteredOrderGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<RegisteredOrderGroup | null>(null);
  const [loading, setLoading] = useState(true);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchRegisteredOrderGroups({ year, province, search: searchTerm });
      setYears(res.years);
      setGroups(res.groups);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดชุดประกาศและคำสั่งไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [year, province, searchTerm, toast]);

  useEffect(() => { loadGroups(); }, [loadGroups]);

  if (selectedGroup) {
    return (
      <RegisteredOrderDetailPanel
        group={selectedGroup}
        province={province}
        isAdmin={isAdmin}
        onBack={() => setSelectedGroup(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-800">ปี พ.ศ.:</span>
          <select aria-label="กรองปีประกาศ" value={year} onChange={(e) => setYear(e.target.value)} className="min-h-9 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 font-semibold text-slate-800">
            <option value="">ทุกปี พ.ศ.</option>
            {years.map((y) => <option key={y} value={y}>พ.ศ. {y}</option>)}
          </select>
          {isSubadmin && <span className="text-slate-500">แสดงเฉพาะจำนวนศูนย์ในจังหวัดที่รับผิดชอบ</span>}
        </div>
        <span className="font-bold text-slate-700">พบ {groups.length.toLocaleString('th-TH')} ชุดประกาศ/คำสั่ง</span>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังจัดกลุ่มศูนย์ตามประกาศและคำสั่งนายทะเบียน..." />
      ) : groups.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          ไม่พบชุดประกาศ/คำสั่งตามเงื่อนไขที่เลือก
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <button
              key={`${g.announcement_no}-${g.announcement_year}`}
              type="button"
              onClick={() => setSelectedGroup(g)}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-blue-400 hover:bg-blue-50/20"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <FileText className="h-4 w-4 text-blue-600" aria-hidden="true" />
                    <span>ประกาศครั้งที่ {g.announcement_no}/{g.announcement_year || '-'}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    {g.center_count.toLocaleString('th-TH')} ศูนย์
                  </span>
                </div>

                {g.committee_order_no && (
                  <p className="text-xs font-semibold text-indigo-700">
                    คำสั่งแต่งตั้ง ที่ {g.committee_order_no}/{g.committee_order_year || g.announcement_year}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />{g.signed_date_label || '-'}
                  </span>
                  {isAdmin && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />{g.province_count.toLocaleString('th-TH')} จังหวัด
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-end border-t border-slate-100 pt-2.5 text-xs font-bold text-blue-700">
                <span>ดูรายชื่อศูนย์ในชุด</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
