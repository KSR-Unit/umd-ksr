'use client';

import React, { useState } from 'react';
import { FileSignature, Loader2, Save } from 'lucide-react';
import type { RegistrySettings } from '@/types/staffCenters';

interface Props {
  initialName: string;
  initialPos1: string;
  initialPos2: string;
  initialTermYears: number;
  readOnly?: boolean;
  saving: boolean;
  onSave: (patch: Partial<RegistrySettings>) => Promise<void>;
}

export function OfficialDocumentSettingsPanel({
  initialName,
  initialPos1,
  initialPos2,
  initialTermYears,
  readOnly = false,
  saving,
  onSave,
}: Props) {
  const [name, setName] = useState(initialName);
  const [pos1, setPos1] = useState(initialPos1);
  const [pos2, setPos2] = useState(initialPos2);
  const [termYears, setTermYears] = useState(initialTermYears);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      registrar_name: name.trim(),
      registrar_position_1: pos1.trim(),
      registrar_position_2: pos2.trim(),
      default_term_years: Math.max(1, Math.min(10, Math.round(termYears))),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <FileSignature className="h-5 w-5 text-blue-600" />
            <span>ผู้ลงนามในประกาศ/คำสั่งนายทะเบียน และอายุวาระคณะทำงาน</span>
          </h2>
          <p className="text-xs text-slate-500">เมื่อเปลี่ยนผู้ดำรงตำแหน่งอธิบดีหรือรักษาราชการแทน สามารถแก้ไขชื่อและตำแหน่งผู้ลงนามได้ที่นี่ทันทีโดยไม่ต้องแก้โค้ด</p>
        </div>
        {!readOnly && (
          <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>บันทึกการตั้งค่าเอกสาร</span>
          </button>
        )}
      </div>

      <fieldset disabled={readOnly} className="grid grid-cols-1 gap-4 disabled:opacity-90 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="doc-reg-name" className="block text-sm font-bold text-slate-800">ชื่อ-นามสกุล นายทะเบียน (ไม่ต้องใส่วงเล็บ) <span className="text-red-600">*</span></label>
          <input
            id="doc-reg-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="เช่น นางสาวนันทรัศมิ์ เทพดลไชย"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="doc-term-yrs" className="block text-sm font-bold text-slate-800">วาระดำรงตำแหน่งคณะทำงานมาตรฐาน (ปี) <span className="text-red-600">*</span></label>
          <input
            id="doc-term-yrs"
            type="number"
            min={1}
            max={10}
            required
            value={termYears}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTermYears(Number(e.target.value) || 3)}
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base font-bold"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="doc-pos1" className="block text-sm font-bold text-slate-800">ตำแหน่งบรรทัดที่ 1</label>
          <input
            id="doc-pos1"
            value={pos1}
            onChange={(e) => setPos1(e.target.value)}
            placeholder="เช่น อธิบดีกรมคุ้มครองสิทธิและเสรีภาพ หรือ รองปลัดกระทรวงยุติธรรม"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="doc-pos2" className="block text-sm font-bold text-slate-800">ตำแหน่งบรรทัดที่ 2 (เว้นว่างได้หากเป็นอธิบดีตัวจริง)</label>
          <input
            id="doc-pos2"
            value={pos2}
            onChange={(e) => setPos2(e.target.value)}
            placeholder="เช่น รักษาราชการแทนอธิบดีกรมคุ้มครองสิทธิและเสรีภาพ"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
          />
        </div>
      </fieldset>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-800">
        <p className="mb-2 text-xs font-bold text-slate-500">ตัวอย่างท้ายประกาศและคำสั่งนายทะเบียนที่จะพิมพ์ออก:</p>
        <p className="font-semibold">({name || '...'})</p>
        {pos1 && <p>{pos1}</p>}
        {pos2 && <p>{pos2}</p>}
        <p>นายทะเบียน</p>
      </div>
    </form>
  );
}
