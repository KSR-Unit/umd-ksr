'use client';

import React from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import type { CenterOrderRecord } from '@/types/staffCenters';
import { formatThaiDateMedium } from '@/utils/termDateHelpers';

const ORDER_META: Record<CenterOrderRecord['order_type'], { label: string; cls: string }> = {
  establishment: { label: 'คำสั่งจัดตั้งศูนย์', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  amendment: { label: 'คำสั่งแก้ไขคณะทำงาน', cls: 'border-blue-200 bg-blue-50 text-blue-800' },
  extension: { label: 'คำสั่งต่อวาระ', cls: 'border-indigo-200 bg-indigo-50 text-indigo-800' },
  termination: { label: 'คำสั่งยุติ/ยกเลิกศูนย์', cls: 'border-rose-200 bg-rose-50 text-rose-800' },
  reactivation: { label: 'ยกเลิกคำสั่งยุติ', cls: 'border-amber-200 bg-amber-50 text-amber-900' },
};

export function CenterOrdersHistoryCard({ orders }: { orders: CenterOrderRecord[] }) {
  const extCount = orders.filter((o) => o.order_type === 'extension').length;
  const amdCount = orders.filter((o) => o.order_type === 'amendment').length;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900">
            แฟ้มประวัติคำสั่งนายทะเบียน ({orders.length.toLocaleString('th-TH')} ฉบับ)
          </h3>
        </div>
        {(extCount > 0 || amdCount > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            {extCount > 0 && (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-indigo-800">
                ต่อวาระแล้ว {extCount.toLocaleString('th-TH')} รอบ
              </span>
            )}
            {amdCount > 0 && (
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-blue-800">
                แก้ไขคณะทำงาน {amdCount.toLocaleString('th-TH')} ครั้ง
              </span>
            )}
          </div>
        )}
      </div>

      {orders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500">
          ยังไม่มีประวัติคำสั่งเพิ่มเติม (คำสั่งต่อวาระ แก้ไข หรือยุติศูนย์จะแสดงเรียงตามวันที่จริงที่นี่อัตโนมัติ)
        </p>
      ) : (
        <div className="space-y-2">
          {orders.map((o) => {
            const meta = ORDER_META[o.order_type] || ORDER_META.amendment;
            const snap = o.member_snapshot;
            const snapParts: string[] = [];
            if (snap?.renewed?.length) snapParts.push(`ต่อวาระ ${snap.renewed.length.toLocaleString('th-TH')} คน`);
            if (snap?.changed?.length) snapParts.push(`ปรับตำแหน่ง ${snap.changed.length.toLocaleString('th-TH')} คน`);
            if (snap?.added?.length) snapParts.push(`แต่งตั้งใหม่ ${snap.added.length.toLocaleString('th-TH')} คน`);
            if (snap?.expired?.length) snapParts.push(`พ้นวาระ ${snap.expired.length.toLocaleString('th-TH')} คน`);

            return (
              <div key={o.id} className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.cls}`}>{meta.label}</span>
                    {o.round_no && o.round_no > 0 && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800">
                        {o.order_type === 'extension' ? `รอบที่ ${o.round_no}` : `ครั้งที่ ${o.round_no}`}
                      </span>
                    )}
                    {!o.round_no && o.batch_no && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800">ครั้งที่ {o.batch_no}</span>
                    )}
                    <span className="font-bold text-slate-900">คำสั่งที่ {o.order_no}/{o.order_year}</span>
                    {o.signed_date && <span className="text-slate-500">ลงวันที่ {formatThaiDateMedium(o.signed_date)}</span>}
                  </div>
                  {o.effective_start_date && o.effective_end_date && (
                    <p className="font-semibold text-indigo-700">
                      มีผลตั้งแต่วันที่ {formatThaiDateMedium(o.effective_start_date)} ถึง {formatThaiDateMedium(o.effective_end_date)}
                    </p>
                  )}
                  {o.summary && <p className="font-medium text-slate-700">{o.summary}</p>}
                  {snapParts.length > 0 && (
                    <p className="text-[11px] font-semibold text-slate-600">สรุปรายบุคคล: {snapParts.join(' • ')}</p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    แหล่งข้อมูล: {o.source === 'legacy_sheet' ? 'ทะเบียนเดิม' : o.created_by_name || 'ระบบทะเบียน UMD'}
                  </p>
                </div>
                {o.pdf_url && (
                  <a
                    href={o.pdf_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 font-bold text-blue-700 hover:bg-blue-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>เปิดไฟล์คำสั่ง</span>
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
