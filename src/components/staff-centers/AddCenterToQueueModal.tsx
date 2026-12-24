'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronRight, Loader2, Plus, Search } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { fetchMasterCentersPage } from '@/services/staffCentersService';
import type { MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';

interface Props {
  open: boolean;
  onClose: () => void;
  queueType: 'amendment' | 'extension' | 'termination';
  province: string;
  onAdded: () => void;
}

const META = {
  amendment: {
    title: 'เลือกศูนย์ที่ขึ้นทะเบียนแล้ว เพื่อส่งคำขอแก้ไขคณะทำงาน',
    subtitle: 'กดเลือกศูนย์เพื่อเปิดหน้าต่างระบุรายชื่อคณะทำงานที่ขอปรับตำแหน่ง พ้นวาระ หรือเพิ่มเติม แล้วส่งเข้าคิวจัดชุด',
  },
  extension: {
    title: 'เพิ่มศูนย์ที่ขึ้นทะเบียนแล้ว เข้าคิวรอคำสั่งต่อวาระ',
    subtitle: 'ค้นหาและกดส่งศูนย์เข้าคิวรอคำสั่งต่อวาระได้ทันที (สามารถเพิ่มหลายศูนย์แล้วค่อยจัดชุดเสนอลงนาม)',
  },
  termination: {
    title: 'เพิ่มศูนย์ที่ขึ้นทะเบียนแล้ว เข้าคิวรอคำสั่งยุบ / ยกเลิก',
    subtitle: 'ค้นหาและกดส่งศูนย์เข้าคิวรอคำสั่งยุติ (สถานะศูนย์จะยังไม่ยุติจนกว่าจะกรอกเลขคำสั่งยุติปิดชุด)',
  },
} as const;

export function AddCenterToQueueModal({ open, onClose, queueType, province, onAdded }: Props) {
  const { toast } = useFeedback();
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<MasterCenter[]>([]);
  const [loading, setLoading] = useState(false);
  const [stagingId, setStagingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<string[]>([]);

  const loadCandidates = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const res = await fetchMasterCentersPage({
        page: 1,
        pageSize: 20,
        search: q,
        province,
        statusFilter: 'registered',
      });
      setRows(res.rows);
    } catch {
      toast('ค้นหารายชื่อศูนย์ไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [province, toast]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setAddedIds([]);
    loadCandidates('');
  }, [open, loadCandidates]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { loadCandidates(search); }, 250);
    return () => clearTimeout(t);
  }, [open, search, loadCandidates]);

  const handleStage = async (c: MasterCenter) => {
    if (queueType === 'amendment') return;
    setStagingId(c.id);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const endpoint =
        queueType === 'extension'
          ? '/api/staff-centers/batch-extension'
          : '/api/staff-centers/batch-termination';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({ action: 'stage', centerId: c.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || 'ส่งศูนย์เข้าคิวไม่สำเร็จ', 'error');
        return;
      }
      setAddedIds((prev) => [...prev, c.id]);
      toast(json.summary || `ส่ง ${c.center_code} เข้าคิวเรียบร้อยแล้ว`);
      onAdded();
    } catch {
      toast('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้', 'error');
    } finally {
      setStagingId(null);
    }
  };

  return (
    <ModalDialog open={open} onClose={onClose} title={META[queueType].title} subtitle={META[queueType].subtitle} maxWidthClass="max-w-2xl">
      <div className="space-y-3.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="พิมพ์รหัสศูนย์ ชื่อศูนย์ ตำบล อำเภอ หรือจังหวัด..."
            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-10 text-base focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" /><span>กำลังค้นหาศูนย์ที่ขึ้นทะเบียนแล้ว...</span>
            </div>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">ไม่พบศูนย์ที่ขึ้นทะเบียนแล้วตามคำค้นหา</p>
          ) : (
            rows.map((c) => {
              const alreadyQueued =
                addedIds.includes(c.id) ||
                (queueType === 'amendment' && Boolean(c.has_pending_amendment)) ||
                (queueType === 'extension' && Boolean(c.has_pending_extension)) ||
                (queueType === 'termination' && Boolean(c.has_pending_termination));

              return (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-blue-700">{c.center_code}</p>
                    <p className="truncate text-sm font-bold text-slate-900">{formatThaiArea(c.subdistrict, c.district, c.province)}</p>
                    <p className="truncate text-xs text-slate-500">{c.name}</p>
                  </div>

                  {queueType === 'amendment' ? (
                    <Link
                      href={`/staff-centers/${c.id}?tab=committees&action=amend`}
                      onClick={onClose}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
                    >
                      <span>{alreadyQueued ? 'แก้ไขคำขอเดิม' : 'ระบุรายชื่อที่ขอแก้'}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : queueType === 'extension' ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Link
                        href={`/staff-centers/${c.id}?tab=committees&action=extend`}
                        onClick={onClose}
                        className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <span>{alreadyQueued ? 'ปรับรายชื่อต่อวาระ' : 'คัดกรองรายชื่อต่อวาระ'}</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                      {!alreadyQueued && (
                        <button
                          type="button"
                          disabled={stagingId === c.id}
                          onClick={() => handleStage(c)}
                          title="ส่งเข้าคิวโดยคงรายชื่อชุดเดิมทั้งหมด"
                          className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
                        >
                          {stagingId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                          <span>ต่อชุดเดิม</span>
                        </button>
                      )}
                    </div>
                  ) : alreadyQueued ? (
                    <span className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                      <Check className="h-3.5 w-3.5" /><span>อยู่ในคิวแล้ว</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={stagingId === c.id}
                      onClick={() => handleStage(c)}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                      {stagingId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                      <span>ส่งเข้าคิวนี้</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
