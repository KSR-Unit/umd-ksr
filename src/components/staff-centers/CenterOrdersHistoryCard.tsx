'use client';

import React from 'react';
import { ExternalLink, FileText } from 'lucide-react';
import type { CenterOrderRecord } from '@/types/staffCenters';

const ORDER_META: Record<CenterOrderRecord['order_type'], { label: string; cls: string }> = {
  establishment: { label: 'คำสั่งจัดตั้งศูนย์', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  amendment: { label: 'คำสั่งแก้ไขคณะทำงาน', cls: 'border-blue-200 bg-blue-50 text-blue-800' },
  extension: { label: 'คำสั่งต่อวาระ', cls: 'border-indigo-200 bg-indigo-50 text-indigo-800' },
  termination: { label: 'คำสั่งยุติ/ยกเลิกศูนย์', cls: 'border-rose-200 bg-rose-50 text-rose-800' },
  reactivation: { label: 'ยกเลิกคำสั่งยุติ', cls: 'border-amber-200 bg-amber-50 text-amber-900' },
};

function fmtDate(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }).format(d);
}

export function CenterOrdersHistoryCard({ orders }: { orders: CenterOrderRecord[] }) {
  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 text-blue-600" aria-hidden="true" />
        <h3 className="text-sm font-bold text-slate-900">แฟ้มประวัติคำสั่งนายทะเบียน ({orders.length.toLocaleString('th-TH')} ฉบับ)</h3>
      </div>

      {orders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 py-5 text-center text-xs text-slate-500">
          ยังไม่มีประวัติคำสั่งที่บันทึกผ่านระบบเว็บ (คำสั่งจัดตั้ง แก้ไข ต่อวาระ หรือยุติศูนย์ที่บันทึกใหม่จะแสดงที่นี่อัตโนมัติ)
        </p>
      ) : (
        <div className="space-y-2">
          {orders.map((o) => {
            const meta = ORDER_META[o.order_type] || ORDER_META.amendment;
            return (
              <div key={o.id} className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.cls}`}>{meta.label}</span>
                    {o.batch_no && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-800">ครั้งที่ {o.batch_no}</span>}
                    <span className="font-bold text-slate-900">คำสั่งที่ {o.order_no}/{o.order_year}</span>
                    {o.signed_date && <span className="text-slate-500">ลงวันที่ {fmtDate(o.signed_date)}</span>}
                  </div>
                  {o.summary && <p className="font-medium text-slate-800">{o.summary}</p>}
                  {o.effective_start_date && o.effective_end_date && (
                    <p className="text-indigo-700 font-semibold">
                      วาระ: {fmtDate(o.effective_start_date)} ถึง {fmtDate(o.effective_end_date)}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500">บันทึกโดย: {o.created_by_name || '-'}</p>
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
