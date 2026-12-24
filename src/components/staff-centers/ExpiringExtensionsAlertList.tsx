'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, ChevronRight, Loader2, MapPin, Phone, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { ExpiringExtensionCenterRow } from '@/types/staffCenters';
import { fetchExpiringExtensionCenters } from '@/services/staffCentersService';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';

interface Props {
  province: string;
  searchTerm: string;
  onQueued: () => void;
  onCountsLoaded?: (counts: { expiring90d: number; pastDue: number }) => void;
}

const PAGE_SIZE = 20;

function formatThaiDate(iso: string | null): string {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium' }).format(d);
}

export function ExpiringExtensionsAlertList({ province, searchTerm, onQueued, onCountsLoaded }: Props) {
  const { toast } = useFeedback();
  const [mode, setMode] = useState<'expiring_90d' | 'past_due'>('expiring_90d');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<ExpiringExtensionCenterRow[]>([]);
  const [total, setTotal] = useState(0);
  const [exp90Count, setExp90Count] = useState(0);
  const [pastCount, setPastCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [stagingId, setStagingId] = useState<string | null>(null);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchExpiringExtensionCenters({
        mode,
        province,
        search: searchTerm,
        page,
        pageSize: PAGE_SIZE,
      });
      setRows(res.rows);
      setTotal(res.total);
      setExp90Count(res.expiring90dCenters);
      setPastCount(res.pastDueCenters);
      onCountsLoaded?.({ expiring90d: res.expiring90dCenters, pastDue: res.pastDueCenters });
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดรายชื่อศูนย์ใกล้ครบวาระไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [mode, province, searchTerm, page, toast, onCountsLoaded]);

  useEffect(() => { setPage(1); }, [mode, province, searchTerm]);
  useEffect(() => { loadRows(); }, [loadRows]);

  const handleQuickStage = async (c: ExpiringExtensionCenterRow) => {
    setStagingId(c.id);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/batch-extension', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({ action: 'stage', centerId: c.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || 'ส่งศูนย์เข้าคิวต่อวาระไม่สำเร็จ', 'error');
        return;
      }
      toast(json.summary || `ส่ง ${c.center_code} เข้าคิวต่อวาระเรียบร้อยแล้ว`);
      onQueued();
      loadRows();
    } catch {
      toast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error');
    } finally {
      setStagingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-slate-800">
          <CalendarClock className="h-4 w-4 text-amber-700" />
          แจ้งเตือนวาระอัตโนมัติ (ไม่รวมศูนย์ที่ส่งเข้าคิวแล้ว):
        </span>
        <button
          type="button"
          onClick={() => setMode('expiring_90d')}
          className={`min-h-9 rounded-lg px-3 py-1.5 font-bold transition ${mode === 'expiring_90d' ? 'bg-amber-700 text-white' : 'border border-amber-300 bg-white text-slate-700 hover:bg-amber-50'}`}
        >
          ใกล้ครบวาระภายใน 90 วัน ({exp90Count.toLocaleString('th-TH')} ศูนย์)
        </button>
        <button
          type="button"
          onClick={() => setMode('past_due')}
          className={`min-h-9 rounded-lg px-3 py-1.5 font-bold transition ${mode === 'past_due' ? 'bg-rose-700 text-white' : 'border border-rose-200 bg-white text-slate-700 hover:bg-rose-50'}`}
        >
          เลยกำหนดต่อวาระแล้ว ({pastCount.toLocaleString('th-TH')} ศูนย์)
        </button>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังตรวจสอบศูนย์ที่ใกล้ครบวาระ..." />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          ไม่มีศูนย์ในกลุ่มนี้ตามเงื่อนไขที่กรอง
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.map((c) => (
            <div key={c.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-blue-700">{c.center_code}</span>
                    <h3 className="text-base font-bold text-slate-900">{formatThaiArea(c.subdistrict, c.district, c.province)}</h3>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${mode === 'past_due' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                    ครบวาระ {formatThaiDate(c.earliest_term_end)}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{c.name}</span>
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-700">
                  คณะทำงานครบวาระ {c.affected_members.toLocaleString('th-TH')} / {c.active_members.toLocaleString('th-TH')} คน
                </p>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Phone className="h-3.5 w-3.5" />{c.phone || '-'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={stagingId === c.id}
                    onClick={() => handleQuickStage(c)}
                    title="ส่งเข้าคิวต่อวาระโดยคงรายชื่อชุดเดิม"
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    {stagingId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                    <span>ต่อชุดเดิม</span>
                  </button>
                  <Link
                    href={`/staff-centers/${c.id}?tab=committees&action=extend`}
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <span>คัดกรองรายชื่อเข้าคิว</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} onChange={setPage} />
    </div>
  );
}
