'use client';

import React, { useState } from 'react';
import { Plus, Trash2, Save, RotateCcw, Loader2, X } from 'lucide-react';
import { VENUE_CATEGORIES, type VenueCategory } from '@/config/venueOptions';

interface Props {
  categories: VenueCategory[];
  readOnly?: boolean;
  saving: boolean;
  onSave: (next: VenueCategory[]) => Promise<void>;
}

export function VenueSettingsPanel({ categories, readOnly = false, saving, onSave }: Props) {
  const [list, setList] = useState<VenueCategory[]>(() => structuredClone(categories));
  const [newCatName, setNewCatName] = useState('');
  const [orgDrafts, setOrgDrafts] = useState<Record<number, string>>({});

  const addCategory = () => {
    const name = newCatName.trim();
    if (!name || list.some((c) => c.venueType === name)) return;
    setList((prev) => [...prev, { venueType: name, organizations: [] }]);
    setNewCatName('');
  };

  const removeCategory = (idx: number) => {
    setList((prev) => prev.filter((_, i) => i !== idx));
  };

  const renameCategory = (idx: number, val: string) => {
    setList((prev) => prev.map((c, i) => (i === idx ? { ...c, venueType: val } : c)));
  };

  const addOrg = (catIdx: number) => {
    const name = (orgDrafts[catIdx] || '').trim();
    if (!name) return;
    setList((prev) =>
      prev.map((c, i) =>
        i === catIdx && !c.organizations.includes(name)
          ? { ...c, organizations: [...c.organizations, name] }
          : c
      )
    );
    setOrgDrafts((p) => ({ ...p, [catIdx]: '' }));
  };

  const removeOrg = (catIdx: number, orgName: string) => {
    setList((prev) =>
      prev.map((c, i) =>
        i === catIdx ? { ...c, organizations: c.organizations.filter((o) => o !== orgName) } : c
      )
    );
  };

  const resetDefaults = () => {
    setList(VENUE_CATEGORIES.map((v) => ({ venueType: v.venueType, organizations: [...v.organizations] })));
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">ตัวเลือกประเภทและลักษณะสถานที่ตั้งศูนย์</h2>
          <p className="text-xs text-slate-500">เพิ่มหรือปรับตัวเลือกในดรอปดาวน์หน้าขึ้นทะเบียนศูนย์ได้ทันทีโดยไม่ต้องแก้โค้ด</p>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={resetDefaults} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              <RotateCcw className="h-3.5 w-3.5" /><span>คืนค่าเริ่มต้น</span>
            </button>
            <button type="button" disabled={saving} onClick={() => onSave(list)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span>บันทึกตัวเลือกสถานที่</span>
            </button>
          </div>
        )}
      </div>

      <fieldset disabled={readOnly} className="space-y-4 disabled:opacity-90">
      {!readOnly && (
        <div className="flex gap-2">
          <input
            placeholder="เพิ่มหมวดประเภทสถานที่ใหม่ เช่น ศูนย์บริการร่วม..."
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCategory(); } }}
            className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-base"
          />
          <button type="button" onClick={addCategory} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
            <Plus className="h-4 w-4" /><span>เพิ่มหมวด</span>
          </button>
        </div>
      )}

      <div className="space-y-3">
        {list.map((cat, idx) => (
          <div key={idx} className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <input
                aria-label="ชื่อประเภทสถานที่"
                value={cat.venueType}
                onChange={(e) => renameCategory(idx, e.target.value)}
                className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-bold text-slate-900"
              />
              {!readOnly && (
                <button type="button" onClick={() => removeCategory(idx)} aria-label="ลบหมวดสถานที่" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {cat.organizations.map((org) => (
                <span key={org} className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800">
                  <span>{org}</span>
                  {!readOnly && (
                    <button type="button" onClick={() => removeOrg(idx, org)} aria-label={`ลบ ${org}`} className="text-slate-400 hover:text-rose-600">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {!readOnly && (
              <div className="flex gap-2">
                <input
                  placeholder={`เพิ่มลักษณะสถานที่ในหมวด "${cat.venueType}"...`}
                  value={orgDrafts[idx] || ''}
                  onChange={(e) => setOrgDrafts((p) => ({ ...p, [idx]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addOrg(idx); } }}
                  className="min-h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <button type="button" onClick={() => addOrg(idx)} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100">
                  <Plus className="h-3.5 w-3.5" /><span>เพิ่มรายการย่อย</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      </fieldset>
    </div>
  );
}
