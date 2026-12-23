'use client';

import React, { useState } from 'react';
import { Plus, Trash2, Save, RotateCcw, Loader2 } from 'lucide-react';
import { DEFAULT_GRADE_TIERS } from '@/config/centerStandards';
import type { GradeTierRule } from '@/types/staffCenters';

interface Props {
  initialQuota: number;
  initialThreshold: number;
  initialTiers: GradeTierRule[];
  readOnly?: boolean;
  saving: boolean;
  onSave: (patch: { committee_quota: number; pass_threshold: number; grade_tiers: GradeTierRule[] }) => Promise<void>;
}

export function QuotaAndGradesPanel({
  initialQuota,
  initialThreshold,
  initialTiers,
  readOnly = false,
  saving,
  onSave,
}: Props) {
  const [quota, setQuota] = useState(initialQuota);
  const [threshold, setThreshold] = useState(initialThreshold);
  const [tiers, setTiers] = useState<GradeTierRule[]>(() => structuredClone(initialTiers));

  const updateTier = (idx: number, patch: Partial<GradeTierRule>) => {
    setTiers((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  };

  const addTier = () => {
    setTiers((prev) => [...prev, { minScore: 0, label: 'ระดับใหม่' }]);
  };

  const removeTier = (idx: number) => {
    if (tiers.length <= 1) return;
    setTiers((prev) => prev.filter((_, i) => i !== idx));
  };

  const resetDefaults = () => {
    setQuota(15);
    setThreshold(50);
    setTiers(DEFAULT_GRADE_TIERS.map((t) => ({ ...t })));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sorted = [...tiers].sort((a, b) => b.minScore - a.minScore);
    onSave({
      committee_quota: Math.max(1, Math.round(quota)),
      pass_threshold: Math.min(100, Math.max(0, threshold)),
      grade_tiers: sorted,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">โควตาคณะทำงาน เกณฑ์ผ่านขั้นต่ำ และช่วงระดับคะแนน</h2>
          <p className="text-xs text-slate-500">ใช้ตรวจสอบความพร้อมของศูนย์อัตโนมัติและคำนวณระดับผลประเมินมาตรฐาน</p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={resetDefaults} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              <RotateCcw className="h-3.5 w-3.5" /><span>คืนค่าเริ่มต้น</span>
            </button>
            <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>บันทึกเกณฑ์</span>
            </button>
          </div>
        )}
      </div>

      <fieldset disabled={readOnly} className="space-y-5 disabled:opacity-90">

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label htmlFor="st-quota" className="block text-sm font-bold text-slate-800">เพดานจำนวนคณะทำงานสูงสุด (คน)</label>
          <p className="text-xs text-slate-500">ไม่นับรวมตำแหน่งที่ปรึกษาและผู้หมดวาระ</p>
          <input
            id="st-quota"
            type="number"
            min={5}
            max={50}
            required
            value={quota}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setQuota(Number(e.target.value) || 0)}
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-bold"
          />
        </div>

        <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label htmlFor="st-pass" className="block text-sm font-bold text-slate-800">คะแนนตรวจตั้งผ่านขั้นต่ำ (ต้องมากกว่า %)</label>
          <p className="text-xs text-slate-500">เมื่อคะแนนรวมมากกว่าค่านี้และองค์ประกอบครบ ระบบจะเลื่อนเป็นพร้อมขึ้นทะเบียนอัตโนมัติ</p>
          <input
            id="st-pass"
            type="number"
            step="0.01"
            min={0}
            max={99}
            required
            value={threshold}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setThreshold(Number(e.target.value) || 0)}
            className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-bold"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">เกณฑ์ตัดเกรดระดับผลประเมิน (เรียงจากคะแนนสูงไปต่ำ)</h3>
          {!readOnly && (
            <button type="button" onClick={addTier} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100">
              <Plus className="h-3.5 w-3.5" /><span>เพิ่มระดับ</span>
            </button>
          )}
        </div>
        <div className="space-y-2">
          {tiers.map((t, idx) => (
            <div key={idx} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-nowrap">
              <span className="text-xs font-semibold text-slate-600">ตั้งแต่คะแนน</span>
              <input
                type="number"
                step="0.01"
                min={0}
                max={100}
                aria-label="คะแนนขั้นต่ำของระดับ"
                value={t.minScore}
                onFocus={(e) => e.target.select()}
                onChange={(e) => updateTier(idx, { minScore: Number(e.target.value) || 0 })}
                className="min-h-10 w-28 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-center text-base font-bold"
              />
              <span className="text-xs font-semibold text-slate-600">ขึ้นไป →</span>
              <input
                aria-label="ชื่อระดับผลประเมิน"
                value={t.label}
                onChange={(e) => updateTier(idx, { label: e.target.value })}
                className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-semibold"
              />
              {!readOnly && (
                <button type="button" onClick={() => removeTier(idx)} aria-label="ลบระดับคะแนน" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      </fieldset>
    </form>
  );
}
