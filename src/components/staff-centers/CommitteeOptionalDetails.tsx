'use client';

import React from 'react';
import type { CenterCommittee } from '@/types/staffCenters';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { toDisplayImageUrl } from '@/utils/imageUrl';

interface Props {
  form: Partial<CenterCommittee>;
  userId?: string;
  postcodeOptions: string[];
  canEditOrderFields?: boolean;
  onChange: (patch: Partial<CenterCommittee>) => void;
}

export function CommitteeOptionalDetails({
  form,
  userId = '',
  postcodeOptions,
  canEditOrderFields = false,
  onChange,
}: Props) {
  return (
    <details className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
      <summary className="cursor-pointer text-xs font-bold text-slate-700 select-none">
        ข้อมูลเพิ่มเติม เช่น รูปภาพคณะทำงาน ที่อยู่รายบุคคล อีเมล และเลขคำสั่งแต่งตั้ง (ไม่บังคับกรอก)
      </summary>
      <div className="mt-3 space-y-3">
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          {form.photo_url && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={toDisplayImageUrl(form.photo_url, 'w240')}
                alt="รูปคณะทำงาน"
                loading="lazy"
                className="h-14 w-14 rounded-full border border-slate-200 object-cover"
              />
              <span className="text-xs font-semibold text-slate-600">รูปโปรไฟล์คณะทำงานปัจจุบัน</span>
            </div>
          )}
          <HybridFileField
            label="รูปภาพคณะทำงาน (ใช้ร่วมกับหน้าโปรไฟล์ฝั่งศูนย์)"
            value={form.photo_url || ''}
            onChange={(url) => onChange({ photo_url: url })}
            folderPrefix="committee_avatar"
            userId={userId || 'staff'}
            compact
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="cm-eth" className="block text-xs font-semibold text-slate-700">เชื้อชาติ</label>
            <input id="cm-eth" value={form.ethnicity || ''} onChange={(e) => onChange({ ethnicity: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-nat" className="block text-xs font-semibold text-slate-700">สัญชาติ</label>
            <input id="cm-nat" value={form.nationality || ''} onChange={(e) => onChange({ nationality: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-email" className="block text-xs font-semibold text-slate-700">อีเมล</label>
            <input id="cm-email" type="email" placeholder="ถ้ามี" value={form.email || ''} onChange={(e) => onChange({ email: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <input aria-label="บ้านเลขที่" placeholder="บ้านเลขที่" value={form.address_no || ''} onChange={(e) => onChange({ address_no: e.target.value })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
          <input aria-label="หมู่ที่" placeholder="หมู่ที่" value={form.moo || ''} onChange={(e) => onChange({ moo: e.target.value })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
          <input aria-label="ตรอก/ซอย/ถนน" placeholder="ตรอก/ซอย/ถนน" value={form.road_soi || ''} onChange={(e) => onChange({ road_soi: e.target.value })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
          <select
            aria-label="รหัสไปรษณีย์"
            value={form.postcode || ''}
            onChange={(e) => onChange({ postcode: e.target.value })}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
          >
            <option value="">-- รหัสไปรษณีย์ --</option>
            {postcodeOptions.map((pc) => <option key={pc} value={pc}>{pc}</option>)}
          </select>
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <input aria-label="เลขคำสั่งแต่งตั้ง" disabled={!canEditOrderFields} placeholder="เลขคำสั่งแต่งตั้ง" value={form.order_no || ''} onChange={(e) => onChange({ order_no: e.target.value })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600" />
            <input aria-label="ปีคำสั่ง" disabled={!canEditOrderFields} inputMode="numeric" maxLength={4} placeholder="ปีคำสั่ง พ.ศ." value={form.order_year || ''} onFocus={(e) => e.target.select()} onChange={(e) => onChange({ order_year: e.target.value.replace(/\D/g, '').slice(0, 4) })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600" />
          </div>
          <p className="text-[11px] text-slate-500">
            ระบบประทับเลขคำสั่งและวาระอัตโนมัติจากคำสั่งตั้งศูนย์ แก้ไข และต่อวาระ
          </p>
          {(form.term_start_date || form.term_end_date || form.amendment_order_no || form.extension_order_no) && (
            <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
              {form.term_start_date && <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-700 border border-slate-200">เริ่มวาระ {form.term_start_date}</span>}
              {form.term_end_date && <span className="rounded-full bg-white px-2.5 py-0.5 text-slate-700 border border-slate-200">ครบวาระ {form.term_end_date}</span>}
              {form.amendment_order_no && <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-800 border border-blue-200">แก้ไข {form.amendment_order_no}/{form.amendment_order_year || '-'}</span>}
              {form.extension_order_no && <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-800 border border-indigo-200">ต่อวาระ {form.extension_order_no}/{form.extension_order_year || '-'}</span>}
            </div>
          )}
          {Array.isArray(form.order_history) && form.order_history.length > 0 && (
            <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-2.5 text-[11px]">
              <p className="font-bold text-slate-700">ประวัติคำสั่งรายบุคคล ({form.order_history.length.toLocaleString('th-TH')} รายการ)</p>
              {form.order_history.map((h, i) => (
                <p key={`${h.type}-${h.order_no}-${h.order_year}-${i}`} className="text-slate-600">
                  • {h.type === 'extension' ? 'ต่อวาระ' : h.type === 'amendment' ? 'แก้ไข' : 'แต่งตั้ง'} คำสั่งที่ <strong>{h.order_no}/{h.order_year}</strong>
                  {h.role ? ` (${h.role})` : ''}
                  {h.status === 'expired' ? ' • พ้นวาระ' : ''}
                  {h.effective_start_date && h.effective_end_date ? ` • มีผล ${h.effective_start_date} ถึง ${h.effective_end_date}` : h.signed_date ? ` • ลงวันที่ ${h.signed_date}` : ''}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </details>
  );
}
