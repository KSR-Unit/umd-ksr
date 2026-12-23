'use client';

import React, { useState } from 'react';
import { Clock, Lock, Save, Loader2, ShieldCheck } from 'lucide-react';

interface Props {
  initialTtlMinutes: number;
  initialLockPast: boolean;
  readOnly?: boolean;
  saving: boolean;
  onSave: (patch: { verify_link_ttl_minutes: number; lock_past_assessments: boolean }) => Promise<void>;
}

const TTL_PRESETS = [
  { minutes: 30, label: '30 นาที (ความปลอดภัยสูงสุด)' },
  { minutes: 120, label: '2 ชั่วโมง' },
  { minutes: 1440, label: '24 ชั่วโมง (แนะนำ)' },
  { minutes: 4320, label: '3 วัน' },
  { minutes: 10080, label: '7 วัน' },
];

export function SuperAdminPolicyPanel({
  initialTtlMinutes,
  initialLockPast,
  readOnly = false,
  saving,
  onSave,
}: Props) {
  const [ttlMinutes, setTtlMinutes] = useState(initialTtlMinutes || 1440);
  const [lockPast, setLockPast] = useState(initialLockPast);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clamped = Math.min(43200, Math.max(5, Math.round(Number(ttlMinutes) || 1440)));
    onSave({
      verify_link_ttl_minutes: clamped,
      lock_past_assessments: lockPast,
    });
  };

  const formatTtlHint = (mins: number) => {
    if (mins < 60) return `${mins.toLocaleString('th-TH')} นาที`;
    if (mins % 1440 === 0) return `${(mins / 1440).toLocaleString('th-TH')} วัน`;
    if (mins % 60 === 0) return `${(mins / 60).toLocaleString('th-TH')} ชั่วโมง`;
    return `${Math.floor(mins / 60).toLocaleString('th-TH')} ชั่วโมง ${mins % 60} นาที`;
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-rose-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">นโยบายความปลอดภัยและการควบคุมสิทธิ์ (เฉพาะผู้ดูแลระบบสูงสุด)</h2>
            <p className="text-xs text-slate-500">ปรับอายุลิงก์ยืนยันตัวตนและการล็อกผลประเมินย้อนหลังได้ทันทีโดยไม่ต้องแก้โค้ด</p>
          </div>
        </div>
        {!readOnly && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>บันทึกนโยบายความปลอดภัย</span>
          </button>
        )}
      </div>

      <fieldset disabled={readOnly} className="space-y-5 disabled:opacity-90">

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Clock className="h-4 w-4 text-blue-600" />
          <span>1. อายุลิงก์ยืนยันตัวตนและรับรหัสเข้าใช้งานของคณะทำงาน</span>
        </div>
        <p className="text-xs text-slate-600">
          เลือกช่วงเวลาที่ต้องการ หรือพิมพ์ระบุจำนวนนาทีเอง (ปัจจุบัน: <strong className="text-blue-700">{formatTtlHint(ttlMinutes)}</strong>)
        </p>
        <div className="flex flex-wrap gap-2">
          {TTL_PRESETS.map((p) => (
            <button
              key={p.minutes}
              type="button"
              onClick={() => setTtlMinutes(p.minutes)}
              className={`min-h-10 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                ttlMinutes === p.minutes
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <label htmlFor="sa-ttl" className="text-xs font-semibold text-slate-700">กำหนดเอง (นาที):</label>
          <input
            id="sa-ttl"
            type="number"
            min={5}
            max={43200}
            required
            value={ttlMinutes}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTtlMinutes(Number(e.target.value) || 0)}
            className="min-h-10 w-32 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-center text-base font-bold"
          />
          <span className="text-xs text-slate-500">นาที (ต่ำสุด 5 นาที สูงสุด 43,200 นาที / 30 วัน)</span>
        </div>
      </div>

      <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Lock className="h-4 w-4 text-amber-700" />
          <span>2. การล็อกผลประเมินย้อนหลังและผลตรวจตั้งที่ขึ้นทะเบียนแล้ว</span>
        </div>
        <label className="flex cursor-pointer items-start gap-3 pt-1">
          <input
            type="checkbox"
            checked={lockPast}
            onChange={(e) => setLockPast(e.target.checked)}
            className="mt-1 h-4 w-4 rounded"
          />
          <span className="text-xs leading-relaxed text-slate-700">
            <strong>เปิดใช้งานการล็อกข้อมูลย้อนหลัง (แนะนำ):</strong> เจ้าหน้าที่ทั่วไปแก้ไข/ลบได้เฉพาะผลประเมินปีงบประมาณปัจจุบันและผลตรวจตั้งของศูนย์ที่ยังไม่ขึ้นทะเบียนเท่านั้น ส่วนผลประเมินปีที่ผ่านมาหรือผลตรวจตั้งของศูนย์ที่ขึ้นทะเบียนแล้ว จะเห็นปุ่มแก้ไข/ลบได้เฉพาะผู้ดูแลระบบสูงสุด
          </span>
        </label>
      </div>
      </fieldset>
    </form>
  );
}
