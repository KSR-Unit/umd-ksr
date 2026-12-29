'use client';

import React, { useState } from 'react';
import { Calendar, CheckCircle2, CopyPlus, Lock, PauseCircle, PlayCircle, Unlock } from 'lucide-react';
import { computeAutoRoundStatus } from '@/lib/awardRoundStatus';
import type { AwardRoundRecord } from './AwardRoundsPanel';

export function AwardRoundHeader({
  rounds,
  selectedRound,
  saving,
  onSelectRound,
  onCreateRound,
  onActivateRound,
  onTogglePause,
  onReopenClosed,
}: {
  rounds: AwardRoundRecord[];
  selectedRound: AwardRoundRecord | null;
  saving: boolean;
  onSelectRound: (id: string) => void;
  onCreateRound: (newYear: string, cloneFromYear: string) => Promise<void>;
  onActivateRound: (round: AwardRoundRecord) => Promise<void>;
  onTogglePause: (round: AwardRoundRecord) => Promise<void>;
  onReopenClosed: (round: AwardRoundRecord) => Promise<void>;
}) {
  const maxYear = rounds.reduce((m, r) => Math.max(m, parseInt(r.year, 10) || 2570), 2570);
  const [showCreate, setShowCreate] = useState(false);
  const [newYear, setNewYear] = useState(String(maxYear + 1));

  const autoStatus = selectedRound
    ? computeAutoRoundStatus(selectedRound.status, selectedRound.start_date, selectedRound.end_date)
    : null;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="award-round-select" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
            <Calendar className="h-4 w-4 text-blue-600" />
            <span>รอบปีประกวด:</span>
          </label>
          <select
            id="award-round-select"
            value={selectedRound?.id || ''}
            onChange={(e) => onSelectRound(e.target.value)}
            className="min-h-11 rounded-xl border border-blue-300 bg-blue-50/60 px-3.5 py-2 text-base font-bold text-blue-950 focus:border-blue-600 focus:outline-hidden sm:text-sm"
          >
            {rounds.map((r) => {
              const st = computeAutoRoundStatus(r.status, r.start_date, r.end_date);
              return (
                <option key={r.id} value={r.id}>
                  ปี {r.year}{r.is_active ? ' ★ รอบหลัก' : ''} — {st.label}
                </option>
              );
            })}
          </select>
          <button
            type="button"
            onClick={() => { setNewYear(String(maxYear + 1)); setShowCreate((v) => !v); }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
          >
            <CopyPlus className="h-4 w-4" /><span>+ สร้างรอบปีใหม่</span>
          </button>
        </div>

        {selectedRound && autoStatus && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${autoStatus.badgeClass}`}>
              {autoStatus.isLocked && <Lock className="h-3.5 w-3.5" />}
              <span>{autoStatus.label}</span>
            </span>

            {!selectedRound.is_active && !autoStatus.isLocked && (
              <button type="button" disabled={saving} onClick={() => onActivateRound(selectedRound)} className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                <CheckCircle2 className="h-3.5 w-3.5" /><span>ตั้งเป็นรอบหลัก</span>
              </button>
            )}

            {autoStatus.isLocked ? (
              <button type="button" disabled={saving} onClick={() => onReopenClosed(selectedRound)} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50">
                <Unlock className="h-3.5 w-3.5" /><span>ปลดล็อกรอบนี้</span>
              </button>
            ) : (
              <button type="button" disabled={saving} onClick={() => onTogglePause(selectedRound)} className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                {selectedRound.status === 'draft' ? <PlayCircle className="h-3.5 w-3.5 text-emerald-600" /> : <PauseCircle className="h-3.5 w-3.5 text-amber-600" />}
                <span>{selectedRound.status === 'draft' ? 'เปิดอัตโนมัติตามวันที่' : 'พักรับสมัครชั่วคราว'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {showCreate && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span>ปีประกวดใหม่ (พ.ศ. 4 หลัก)</span>
            <input type="text" maxLength={4} value={newYear} onChange={(e) => setNewYear(e.target.value.replace(/\D/g, ''))} className="w-32 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
          </label>
          <button
            type="button"
            disabled={saving || newYear.length !== 4}
            onClick={async () => {
              await onCreateRound(newYear, selectedRound?.year || String(maxYear));
              setShowCreate(false);
            }}
            className="min-h-11 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            สร้างรอบปี {newYear} (คัดลอกเกณฑ์จากปี {selectedRound?.year || maxYear})
          </button>
        </div>
      )}

      {selectedRound && autoStatus?.isLocked && (
        <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700">
          <Lock className="h-4 w-4 shrink-0 text-slate-500" />
          <span>รอบปี {selectedRound.year} ถูกปิดรอบประกาศผลแล้ว — แสดงผลในโหมดประวัติย้อนหลัง (หากต้องการแก้ไข กด “ปลดล็อกรอบนี้”)</span>
        </div>
      )}
    </div>
  );
}
