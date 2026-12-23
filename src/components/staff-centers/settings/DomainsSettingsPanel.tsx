'use client';

import React, { useState } from 'react';
import { Plus, Trash2, Save, RotateCcw, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { ANNUAL_DOMAINS, ESTABLISHMENT_DOMAINS, type DomainDef } from '@/config/centerStandards';

interface Props {
  initialEstDomains: DomainDef[];
  initialAnnDomains: DomainDef[];
  readOnly?: boolean;
  saving: boolean;
  onSave: (patch: { establishment_domains: DomainDef[]; annual_domains: DomainDef[] }) => Promise<void>;
}

export function DomainsSettingsPanel({
  initialEstDomains,
  initialAnnDomains,
  readOnly = false,
  saving,
  onSave,
}: Props) {
  const [mode, setMode] = useState<'establishment' | 'annual'>('establishment');
  const [estDomains, setEstDomains] = useState<DomainDef[]>(() => structuredClone(initialEstDomains));
  const [annDomains, setAnnDomains] = useState<DomainDef[]>(() => structuredClone(initialAnnDomains));
  const [openDomId, setOpenDomId] = useState<string | null>(initialEstDomains[0]?.id || null);

  const activeList = mode === 'establishment' ? estDomains : annDomains;
  const setActiveList = mode === 'establishment' ? setEstDomains : setAnnDomains;
  const totalWeight = activeList.reduce((acc, d) => acc + (Number(d.weight) || 0), 0);

  const updateDomain = (dIdx: number, patch: Partial<DomainDef>) => {
    setActiveList((prev) => prev.map((d, i) => (i === dIdx ? { ...d, ...patch } : d)));
  };

  const updateIndicatorLabel = (dIdx: number, iIdx: number, label: string) => {
    setActiveList((prev) =>
      prev.map((d, i) =>
        i === dIdx
          ? { ...d, indicators: d.indicators.map((ind, j) => (j === iIdx ? { ...ind, label } : ind)) }
          : d
      )
    );
  };

  const updateOptionLabel = (dIdx: number, iIdx: number, oIdx: number, label: string) => {
    setActiveList((prev) =>
      prev.map((d, i) =>
        i === dIdx
          ? {
              ...d,
              indicators: d.indicators.map((ind, j) =>
                j === iIdx
                  ? { ...ind, options: ind.options.map((o, k) => (k === oIdx ? { ...o, label } : o)) }
                  : ind
              ),
            }
          : d
      )
    );
  };

  const addIndicator = (dIdx: number) => {
    setActiveList((prev) =>
      prev.map((d, i) => {
        if (i !== dIdx) return d;
        const nextCode = `${dIdx + 1}.${d.indicators.length + 1}`;
        return {
          ...d,
          indicators: [
            ...d.indicators,
            {
              code: nextCode,
              label: 'หัวข้อตัวชี้วัดใหม่',
              maxScore: 2,
              options: [
                { score: 2, label: 'ครบถ้วนตามเกณฑ์' },
                { score: 1, label: 'มีบางส่วน' },
                { score: 0, label: 'ไม่มี' },
              ],
            },
          ],
        };
      })
    );
  };

  const removeIndicator = (dIdx: number, iIdx: number) => {
    setActiveList((prev) =>
      prev.map((d, i) =>
        i === dIdx && d.indicators.length > 1
          ? { ...d, indicators: d.indicators.filter((_, j) => j !== iIdx) }
          : d
      )
    );
  };

  const resetCurrentMode = () => {
    if (mode === 'establishment') setEstDomains(structuredClone(ESTABLISHMENT_DOMAINS));
    else setAnnDomains(structuredClone(ANNUAL_DOMAINS));
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">ตัวชี้วัดและค่าน้ำหนักแบบตรวจประเมิน</h2>
          <p className="text-xs text-slate-500">ปรับปรุงข้อความตัวชี้วัด เกณฑ์ให้คะแนน และค่าน้ำหนักแต่ละด้านได้โดยไม่ต้องแก้โค้ด</p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={resetCurrentMode} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              <RotateCcw className="h-3.5 w-3.5" /><span>คืนค่าชุดนี้</span>
            </button>
            <button type="button" disabled={saving} onClick={() => onSave({ establishment_domains: estDomains, annual_domains: annDomains })} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>บันทึกตัวชี้วัดทั้งหมด</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setMode('establishment')} className={`rounded-lg px-3.5 py-2 text-xs font-bold ${mode === 'establishment' ? 'bg-blue-600 text-white' : 'bg-white text-slate-700'}`}>แบบตรวจตั้ง ({estDomains.reduce((a, d) => a + d.indicators.length, 0)} ข้อ)</button>
          <button type="button" onClick={() => setMode('annual')} className={`rounded-lg px-3.5 py-2 text-xs font-bold ${mode === 'annual' ? 'bg-blue-600 text-white' : 'bg-white text-slate-700'}`}>แบบประเมินประจำปี ({annDomains.reduce((a, d) => a + d.indicators.length, 0)} ข้อ)</button>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${totalWeight === 100 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
          ค่าน้ำหนักรวม: {totalWeight} / 100 คะแนน
        </span>
      </div>

      <div className="space-y-3">
        {activeList.map((dom, dIdx) => {
          const isOpen = openDomId === dom.id;
          return (
            <div key={dom.id} className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-4 py-3">
                <input
                  aria-label="ชื่อด้านการประเมิน"
                  disabled={readOnly}
                  value={dom.title}
                  onChange={(e) => updateDomain(dIdx, { title: e.target.value })}
                  className="min-h-10 min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900 disabled:bg-slate-50"
                />
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-700">น้ำหนัก:</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    disabled={readOnly}
                    value={dom.weight}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => updateDomain(dIdx, { weight: Number(e.target.value) || 0 })}
                    className="min-h-10 w-20 rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-center text-base font-bold disabled:bg-slate-50"
                  />
                  <button type="button" onClick={() => setOpenDomId(isOpen ? null : dom.id)} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700">
                    {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="space-y-3 divide-y divide-slate-100 p-4">
                  {dom.indicators.map((ind, iIdx) => (
                    <div key={iIdx} className="space-y-2 pt-3 first:pt-0">
                      <div className="flex items-center gap-2">
                        <input aria-label="รหัสข้อ" disabled={readOnly} value={ind.code} onChange={(e) => setActiveList((prev) => prev.map((d, i) => i === dIdx ? { ...d, indicators: d.indicators.map((x, j) => j === iIdx ? { ...x, code: e.target.value } : x) } : d))} className="min-h-10 w-20 rounded-xl border border-slate-300 px-2.5 py-1 text-center text-sm font-bold text-blue-800 disabled:bg-slate-50" />
                        <input aria-label="ชื่อตัวชี้วัด" disabled={readOnly} value={ind.label} onChange={(e) => updateIndicatorLabel(dIdx, iIdx, e.target.value)} className="min-h-10 flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-semibold disabled:bg-slate-50" />
                        {!readOnly && (
                          <button type="button" onClick={() => removeIndicator(dIdx, iIdx)} aria-label="ลบตัวชี้วัด" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-2 pl-2 sm:grid-cols-3">
                        {ind.options.map((opt, oIdx) => (
                          <div key={opt.score} className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2">
                            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">{opt.score}</span>
                            <input disabled={readOnly} value={opt.label} onChange={(e) => updateOptionLabel(dIdx, iIdx, oIdx, e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs disabled:bg-slate-50" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!readOnly && (
                    <div className="pt-2">
                      <button type="button" onClick={() => addIndicator(dIdx)} className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
                        <Plus className="h-3.5 w-3.5" /><span>เพิ่มตัวชี้วัดในด้านนี้</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
