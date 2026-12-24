'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, FileCheck2, FileText, Printer, Send, Trash2, Undo2, X } from 'lucide-react';
import type { OrderBatchRecord } from '@/types/staffCenters';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { openRegistrarAnnouncementPrint, openRegistrarAppointmentOrderPrint } from '@/utils/registrarOfficialPrint';
import { openBatchAmendmentOrderPrint } from '@/utils/amendmentOrderPrint';

interface Props {
  batch: OrderBatchRecord;
  busy: boolean;
  onRemoveCenter: (batchId: string, centerId: string) => void;
  onToggleStatus: (batch: OrderBatchRecord) => void;
  onDeleteBatch: (batch: OrderBatchRecord) => void;
  onOpenSignModal: (batch: OrderBatchRecord) => void;
}

export function OrderBatchCard({
  batch,
  busy,
  onRemoveCenter,
  onToggleStatus,
  onDeleteBatch,
  onOpenSignModal,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const isDraft = batch.batch_status === 'draft';
  const count = batch.centers.length;

  return (
    <div className={`rounded-2xl border bg-white p-4 shadow-xs ${isDraft ? 'border-amber-200' : 'border-indigo-300 bg-indigo-50/20'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">{batch.title}</h3>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${isDraft ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-indigo-200 bg-indigo-50 text-indigo-800'}`}>
              {isDraft ? 'กำลังจัดชุด' : 'ส่งแฟ้มเสนอลงนามแล้ว'}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
              {count.toLocaleString('th-TH')} ศูนย์
            </span>
          </div>
          {batch.notes && <p className="mt-1 text-xs text-slate-500">{batch.notes}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>{expanded ? 'ซ่อนรายชื่อ' : `ดูรายชื่อ (${count.toLocaleString('th-TH')})`}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            title="ยกเลิกชุดร่างนี้"
            aria-label={`ยกเลิก ${batch.title}`}
            onClick={() => onDeleteBatch(batch)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          {count === 0 ? (
            <p className="py-3 text-center text-xs text-slate-500">ยังไม่มีศูนย์ในชุดนี้ กรุณาติ๊กเลือกศูนย์ด้านล่างแล้วกดหยิบใส่ชุด</p>
          ) : (
            batch.centers.map((c, idx) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-bold text-slate-500">{idx + 1}. </span>
                  <Link href={`/staff-centers/${c.id}`} className="font-bold text-blue-700 hover:underline">
                    {c.center_code}
                  </Link>{' '}
                  <span className="font-medium text-slate-800">{formatThaiArea(c.subdistrict, c.district, c.province)}</span>
                </div>
                {isDraft && (
                  <button
                    type="button"
                    disabled={busy}
                    title="นำออกจากชุดนี้"
                    aria-label={`นำ ${c.center_code} ออกจากชุด`}
                    onClick={() => onRemoveCenter(batch.id, c.id)}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        {batch.batch_type === 'establishment' && (
          <>
            <button
              type="button"
              disabled={count === 0}
              onClick={() => openRegistrarAnnouncementPrint(batch.centers, { batchNo: batch.batch_no || undefined })}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" /><span>พิมพ์ประกาศฯ</span>
            </button>
            <button
              type="button"
              disabled={count === 0}
              onClick={() => openRegistrarAppointmentOrderPrint(batch.centers, { batchNo: batch.batch_no || undefined })}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" /><span>พิมพ์คำสั่ง + บัญชีแนบท้าย</span>
            </button>
          </>
        )}
        {batch.batch_type === 'amendment' && (
          <button
            type="button"
            disabled={count === 0}
            onClick={() => openBatchAmendmentOrderPrint(batch.centers)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" /><span>พิมพ์ร่างคำสั่งแก้ไข + บัญชีแนบท้าย</span>
          </button>
        )}

        <button
          type="button"
          disabled={busy || (isDraft && count === 0)}
          onClick={() => onToggleStatus(batch)}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {isDraft ? <Send className="h-3.5 w-3.5 text-indigo-600" /> : <Undo2 className="h-3.5 w-3.5 text-amber-700" />}
          <span>{isDraft ? 'ส่งแฟ้มเสนอลงนาม' : 'ปลดกลับกำลังจัดชุด'}</span>
        </button>

        <button
          type="button"
          disabled={busy || count === 0}
          onClick={() => onOpenSignModal(batch)}
          className={`ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold text-white shadow-xs disabled:opacity-50 ${
            batch.batch_type === 'termination' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          <FileCheck2 className="h-3.5 w-3.5" />
          <span>
            {batch.batch_type === 'establishment'
              ? 'กรอกเลขประกาศ & คำสั่งปิดชุดนี้'
              : batch.batch_type === 'amendment'
                ? 'กรอกเลขคำสั่งแก้ไขปิดชุดนี้'
                : batch.batch_type === 'extension'
                  ? 'กรอกเลขคำสั่งต่อวาระปิดชุดนี้'
                  : 'กรอกเลขคำสั่งยุติปิดชุดนี้'}
          </span>
        </button>
      </div>
    </div>
  );
}
