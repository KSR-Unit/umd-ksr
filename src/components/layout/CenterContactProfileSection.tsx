'use client';

import React from 'react';
import { Building2, Pencil, Plus } from 'lucide-react';

interface Props {
  centerName: string;
  centerPhone: string;
  centerEmail: string;
  editingCenterPhone: boolean;
  editingCenterEmail: boolean;
  onStartEditPhone: () => void;
  onStartEditEmail: () => void;
  onChangePhone: (v: string) => void;
  onChangeEmail: (v: string) => void;
}

export function CenterContactProfileSection({
  centerName,
  centerPhone,
  centerEmail,
  editingCenterPhone,
  editingCenterEmail,
  onStartEditPhone,
  onStartEditEmail,
  onChangePhone,
  onChangeEmail,
}: Props) {
  const editBtnCls =
    'inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50';

  return (
    <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
      <div className="flex items-start gap-2">
        <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-bold text-blue-950">ข้อมูลติดต่อกลางของศูนย์ฯ (เฉพาะประธานจัดการได้)</p>
          <p className="truncate text-xs text-blue-800">{centerName || 'ข้อมูลกลางที่ใช้ติดต่อประสานงานของศูนย์'}</p>
        </div>
      </div>

      <div className="space-y-2 rounded-lg bg-white/90 p-3 text-sm text-slate-800">
        <div className="flex items-center justify-between gap-2">
          <p><strong>เบอร์โทรกลางศูนย์:</strong> {centerPhone || <span className="text-slate-400">ยังไม่ระบุ</span>}</p>
          {!editingCenterPhone && (
            <button type="button" onClick={onStartEditPhone} className={editBtnCls}>
              {centerPhone ? <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{centerPhone ? 'แก้ไข' : 'เพิ่มเบอร์กลาง'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate">
            <strong>อีเมลกลางศูนย์:</strong> {centerEmail || <span className="text-slate-400">ยังไม่ระบุ</span>}
          </p>
          {!editingCenterEmail && (
            <button type="button" onClick={onStartEditEmail} className={editBtnCls}>
              {centerEmail ? <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{centerEmail ? 'แก้ไข' : 'เพิ่มอีเมลกลาง'}</span>
            </button>
          )}
        </div>
      </div>

      {editingCenterPhone && (
        <div className="space-y-1">
          <label htmlFor="prof-center-phone" className="block text-sm font-semibold text-slate-800">
            เบอร์โทรศัพท์กลางของศูนย์ฯ (9–10 หลัก)
          </label>
          <input
            id="prof-center-phone"
            type="tel"
            maxLength={10}
            pattern="0[0-9]{8,9}"
            inputMode="tel"
            value={centerPhone}
            onChange={(e) => onChangePhone(e.target.value.replace(/\D/g, ''))}
            placeholder="เช่น 0812345678 หรือ 021234567"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
      )}

      {editingCenterEmail && (
        <div className="space-y-1">
          <label htmlFor="prof-center-email" className="block text-sm font-semibold text-slate-800">
            อีเมลกลางของศูนย์ฯ
          </label>
          <input
            id="prof-center-email"
            type="email"
            inputMode="email"
            value={centerEmail}
            onChange={(e) => onChangeEmail(e.target.value)}
            placeholder="เช่น center.name@gmail.com"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}
