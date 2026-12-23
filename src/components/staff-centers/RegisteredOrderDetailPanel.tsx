'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, ExternalLink, FileText, MapPin, Phone, Printer, Search } from 'lucide-react';
import { formatProvinceLabel } from '@/config/provinces';
import type { MasterCenter, RegisteredOrderGroup } from '@/types/staffCenters';
import { fetchCentersByAnnouncementOrder } from '@/services/staffCentersService';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { toIsoFromBeParts } from './CenterRegistryFields';
import { openRegistrarAnnouncementPrint, openRegistrarAppointmentOrderPrint } from '@/utils/registrarOfficialPrint';

interface Props {
  group: RegisteredOrderGroup;
  province: string;
  isAdmin: boolean;
  onBack: () => void;
}

export function RegisteredOrderDetailPanel({ group, province, isAdmin, onBack }: Props) {
  const [centers, setCenters] = useState<MasterCenter[]>([]);
  const [loading, setLoading] = useState(true);
  const [innerSearch, setInnerSearch] = useState('');
  const [innerProv, setInnerProv] = useState('');

  useEffect(() => {
    setLoading(true);
    setInnerSearch('');
    setInnerProv('');
    fetchCentersByAnnouncementOrder(group.announcement_no, group.announcement_year, province || undefined)
      .then(setCenters)
      .catch(() => setCenters([]))
      .finally(() => setLoading(false));
  }, [group.announcement_no, group.announcement_year, province]);

  const provList = useMemo(
    () => Array.from(new Set(centers.map((c) => c.province).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'th')),
    [centers]
  );

  const filtered = useMemo(() => {
    const q = innerSearch.trim().toLowerCase();
    return centers.filter((c) => {
      if (innerProv && c.province !== innerProv) return false;
      if (!q) return true;
      return [c.center_code, c.name, c.subdistrict, c.district, c.province]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [centers, innerProv, innerSearch]);

  const first = centers[0];
  const signedDateIso = first ? toIsoFromBeParts(first.order_date_day, first.order_date_month, first.order_date_year) : '';
  const batchNoStr = `${group.announcement_no}${group.announcement_year ? `/${group.announcement_year}` : ''}`;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-xs">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline">
          <ArrowLeft className="h-4 w-4" /><span>กลับหน้ารวมชุดประกาศ/คำสั่ง</span>
        </button>

        <div className="mt-2 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">ประกาศนายทะเบียน ครั้งที่ {batchNoStr}</h2>
              {group.committee_order_no && (
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                  คำสั่งแต่งตั้งคณะทำงาน ที่ {group.committee_order_no}/{group.committee_order_year || group.announcement_year}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              ลงวันที่ {group.signed_date_label || '-'} • รวม {centers.length.toLocaleString('th-TH')} ศูนย์
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => openRegistrarAnnouncementPrint(filtered, { batchNo: batchNoStr, signedDateIso })}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" /><span>พิมพ์ประกาศฯ</span>
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() =>
                openRegistrarAppointmentOrderPrint(filtered, {
                  batchNo: batchNoStr,
                  orderNo: group.committee_order_no || undefined,
                  orderYear: group.committee_order_year || group.announcement_year,
                  signedDateIso,
                })
              }
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" /><span>พิมพ์คำสั่ง + บัญชีแนบท้าย</span>
            </button>
            {group.pdf_url && (
              <a href={group.pdf_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50">
                <ExternalLink className="h-3.5 w-3.5 text-blue-600" /><span>เปิดไฟล์ PDF</span>
              </a>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={innerSearch}
              onChange={(e) => setInnerSearch(e.target.value)}
              placeholder="ค้นหาศูนย์ภายในชุดนี้..."
              className="min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-sm"
            />
          </div>
          {isAdmin && provList.length > 1 && (
            <select aria-label="กรองจังหวัดในชุดคำสั่ง" value={innerProv} onChange={(e) => setInnerProv(e.target.value)} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold">
              <option value="">ทุกจังหวัดในชุด ({provList.length})</option>
              {provList.map((p) => <option key={p} value={p}>{formatProvinceLabel(p)}</option>)}
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดรายชื่อศูนย์ในชุดประกาศ..." />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((c) => (
            <Link key={c.id} href={`/staff-centers/${c.id}`} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-400">
              <div>
                <span className="text-xs font-bold text-blue-700">{c.center_code}</span>
                <h3 className="text-base font-bold text-slate-900">{formatThaiArea(c.subdistrict, c.district, c.province)}</h3>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{c.name}</span></p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{c.phone || '-'}</span>
                <span className="inline-flex items-center gap-1 font-bold text-blue-700">จัดการแฟ้มศูนย์ <ChevronRight className="h-4 w-4" /></span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
