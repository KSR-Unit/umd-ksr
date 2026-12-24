'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarClock, ChevronRight, FilePenLine, ShieldOff, XCircle } from 'lucide-react';
import type { MasterCenter } from '@/types/staffCenters';

interface Props {
  center: MasterCenter;
  onOpenAmend: () => void;
  onOpenExtend: () => void;
  onOpenTerminate: () => void;
  onCancelAmend: () => void;
  onCancelExtend: () => void;
  onCancelTerminate: () => void;
}

/**
 * แถบเริ่มต้นดำเนินการคำสั่งหลังขึ้นทะเบียนบนหน้าแฟ้มศูนย์
 * รวมทางเข้าทั้ง 3 คำสั่ง (แก้ไขคณะทำงาน / ต่อวาระ / ยุบเลิก) ไว้จุดเดียวอย่างชัดเจน
 */
export function PostRegOrderActionBar({
  center,
  onOpenAmend,
  onOpenExtend,
  onOpenTerminate,
  onCancelAmend,
  onCancelExtend,
  onCancelTerminate,
}: Props) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">ดำเนินการคำสั่งหลังขึ้นทะเบียน (ส่งเข้าคิวจัดชุด หรือบันทึกคำสั่งทันที)</h2>
          <p className="text-xs text-slate-500">เลือกประเภทคำสั่งที่ต้องการ ศูนย์ที่ส่งเข้าคิวจะไปรวมอยู่ในเมนูด้านซ้าย (&quot;แก้ไขคณะทำงาน & ยุบเลิก&quot; หรือ &quot;ต่อวาระคณะทำงาน&quot;) เพื่อจัดชุดเสนอลงนามพร้อมกันหลายศูนย์</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
        {/* 1. แก้ไขคณะทำงาน */}
        <div className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 ${center.has_pending_amendment ? 'border-amber-300 bg-amber-50/70' : 'border-slate-200 bg-slate-50/60'}`}>
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <FilePenLine className="h-4 w-4 text-amber-600" />1. แก้ไขคณะทำงาน
              </span>
              {center.has_pending_amendment && (
                <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-950">อยู่ในคิวแล้ว</span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-600">ปรับตำแหน่ง พ้นวาระ หรือเพิ่มคณะทำงานใหม่ เพื่อรอออกคำสั่งแก้ไขเป็นชุด</p>
          </div>
          {center.has_pending_amendment ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Link href="/staff-centers/amendments" className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-amber-700">
                <span>ไปจัดชุดแก้ไข</span><ChevronRight className="h-3.5 w-3.5" />
              </Link>
              <button type="button" onClick={onOpenAmend} className="min-h-9 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-50">ปรับรายการ</button>
              <button type="button" onClick={onCancelAmend} title="นำออกจากคิว" aria-label="นำคำขอแก้ไขออกจากคิว" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={onOpenAmend} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-50">
              <FilePenLine className="h-3.5 w-3.5" /><span>ส่งคำขอแก้ไขเข้าคิว</span>
            </button>
          )}
        </div>

        {/* 2. ต่อวาระคณะทำงาน */}
        <div className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 ${center.has_pending_extension ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-slate-50/60'}`}>
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <CalendarClock className="h-4 w-4 text-emerald-600" />2. ต่อวาระคณะทำงาน
              </span>
              {center.has_pending_extension && (
                <span className="rounded-full bg-emerald-200/80 px-2 py-0.5 text-[10px] font-bold text-emerald-950">อยู่ในคิวแล้ว</span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-600">เลือกส่งเข้าคิวรอคำสั่งต่อวาระเป็นชุด หรือบันทึกเลขคำสั่งต่อวาระทันที</p>
          </div>
          {center.has_pending_extension ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Link href="/staff-centers/extensions?tab=queue" className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
                <span>ไปจัดชุดต่อวาระ</span><ChevronRight className="h-3.5 w-3.5" />
              </Link>
              <button type="button" onClick={onOpenExtend} className="min-h-9 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-50">คัดกรองรายชื่อ</button>
              <button type="button" onClick={onCancelExtend} title="นำออกจากคิว" aria-label="นำออกจากคิวต่อวาระ" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={onOpenExtend} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-50">
              <CalendarClock className="h-3.5 w-3.5" /><span>ต่อวาระ / ส่งเข้าคิวเป็นชุด</span>
            </button>
          )}
        </div>

        {/* 3. ยุบ / ยกเลิกศูนย์ */}
        <div className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 ${center.has_pending_termination ? 'border-rose-300 bg-rose-50/70' : 'border-slate-200 bg-slate-50/60'}`}>
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <ShieldOff className="h-4 w-4 text-rose-600" />3. ยุบ / ยกเลิกศูนย์
              </span>
              {center.has_pending_termination && (
                <span className="rounded-full bg-rose-200/80 px-2 py-0.5 text-[10px] font-bold text-rose-950">อยู่ในคิวแล้ว</span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-600">เลือกส่งเข้าคิวรอคำสั่งยุติเป็นชุด หรือบันทึกเลขคำสั่งยุติศูนย์ทันที</p>
          </div>
          {center.has_pending_termination ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Link href="/staff-centers/amendments?tab=termination" className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700">
                <span>ไปจัดชุดยุบเลิก</span><ChevronRight className="h-3.5 w-3.5" />
              </Link>
              <button type="button" onClick={onCancelTerminate} title="นำออกจากคิว" aria-label="นำออกจากคิวยุติศูนย์" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button type="button" onClick={onOpenTerminate} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50">
              <ShieldOff className="h-3.5 w-3.5" /><span>ยุบเลิก / ส่งเข้าคิวเป็นชุด</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
