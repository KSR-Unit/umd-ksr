'use client';

import React from 'react';
import { Phone, MapPin } from 'lucide-react';
import type { CenterTrackingItem } from '@/types/domain';
import { formatThaiDate } from '@/utils/formatters';
import { formatThaiArea } from '@/utils/formatThaiArea';

export function TrackingCenterGrid({ items }: { items: CenterTrackingItem[] }) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-sm text-slate-500">
        ไม่พบศูนย์ไกล่เกลี่ยตามเงื่อนไขที่กรอง
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
      {items.slice(0, 150).map((c) => (
        <div
          key={c.id}
          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-bold text-slate-400">{c.unit_code}</span>
                <h3 className="text-sm font-bold text-slate-900">{c.name}</h3>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                  c.status === 'green'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : c.status === 'yellow'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {c.status === 'green'
                  ? `มีผลงาน (${c.reportCount.toLocaleString('th-TH')})`
                  : c.status === 'yellow'
                    ? 'ไม่มีผลงาน'
                    : 'ยังไม่ส่ง'}
              </span>
            </div>

            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span>{formatThaiArea(c.subdistrict, c.district, c.province, true)}</span>
            </p>

            {c.zeroInfo && (
              <div className="mt-2.5 rounded-xl border border-amber-100 bg-amber-50/70 p-2.5 text-xs text-amber-900">
                ผู้ยืนยัน: <strong>{c.zeroInfo.reporter_name}</strong> ({c.zeroInfo.reporter_position}) •{' '}
                {formatThaiDate(c.zeroInfo.created_at)}
              </div>
            )}
          </div>

          {c.phone && c.phone !== '-' && (
            <a
              href={`tel:${c.phone}`}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>โทรติดต่อ ({c.phone})</span>
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
