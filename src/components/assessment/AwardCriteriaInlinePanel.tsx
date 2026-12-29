'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Lock, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  AWARD_CRITERIA_SECTIONS,
  resolveAwardCriteria,
  resolveAwardEligibility,
  type AwardCriteriaSection,
  type AwardEligibilityConfig,
} from '@/config/awardCriteria';
import {
  AWARD_STAGE2_CRITERIA_SECTIONS,
  DEFAULT_AWARD_TIERS_2570,
  resolveAwardTiers,
  resolveStage2Criteria,
  type AwardTierRule,
} from '@/config/awardStage2Criteria';
import type { AwardRoundRecord } from './AwardRoundsPanel';

export function AwardCriteriaInlinePanel({
  round,
  locked,
  onSave,
}: {
  round: AwardRoundRecord;
  locked: boolean;
  onSave: (patch: {
    eligibility_config: AwardEligibilityConfig;
    stage1_criteria_config: AwardCriteriaSection[];
    stage2_criteria_config: AwardCriteriaSection[];
    award_tiers_config: AwardTierRule[];
  }) => Promise<void>;
}) {
  const [sectionTab, setSectionTab] = useState<'stage1' | 'stage2'>('stage1');
  const [stage1PassScore, setStage1PassScore] = useState<number>(
    () => resolveAwardEligibility(round.eligibility_config, round.year).stage1_pass_score || 65
  );
  const [s1, setS1] = useState<AwardCriteriaSection[]>(() => JSON.parse(JSON.stringify(resolveAwardCriteria(round.stage1_criteria_config))));
  const [s2, setS2] = useState<AwardCriteriaSection[]>(() => JSON.parse(JSON.stringify(resolveStage2Criteria((round as any).stage2_criteria_config))));
  const [tiers, setTiers] = useState<AwardTierRule[]>(() => JSON.parse(JSON.stringify(resolveAwardTiers((round as any).award_tiers_config))));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStage1PassScore(resolveAwardEligibility(round.eligibility_config, round.year).stage1_pass_score || 65);
    setS1(JSON.parse(JSON.stringify(resolveAwardCriteria(round.stage1_criteria_config))));
    setS2(JSON.parse(JSON.stringify(resolveStage2Criteria((round as any).stage2_criteria_config))));
    setTiers(JSON.parse(JSON.stringify(resolveAwardTiers((round as any).award_tiers_config))));
  }, [round]);

  const s1Max = s1.reduce((sum, sec) => sum + sec.items.reduce((a, b) => a + (Number(b.maxScore) || 0), 0), 0);
  const s2Max = s2.reduce((sum, sec) => sum + sec.items.reduce((a, b) => a + (Number(b.maxScore) || 0), 0), 0);
  const hasSubs = (round.submission_count || 0) > 0;

  const updateList = (
    setter: React.Dispatch<React.SetStateAction<AwardCriteriaSection[]>>,
    sIdx: number,
    iIdx: number,
    patch: Partial<AwardCriteriaSection['items'][number]>
  ) => {
    setter((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        const nextItems = sec.items.map((it, ii) => (ii === iIdx ? { ...it, ...patch } : it));
        return { ...sec, maxPoints: nextItems.reduce((a, b) => a + (Number(b.maxScore) || 0), 0), items: nextItems };
      })
    );
  };

  const addItem = (setter: React.Dispatch<React.SetStateAction<AwardCriteriaSection[]>>, prefix: string, sIdx: number) => {
    setter((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        const newId = `${prefix}${sec.step}_${sec.items.length + 1}_${Date.now().toString().slice(-3)}`;
        const nextItems = [...sec.items, { id: newId, title: 'ระบุชื่อตัวชี้วัดย่อยใหม่', maxScore: 5, scoreStep: 0.5, rubric: [] }];
        return { ...sec, maxPoints: nextItems.reduce((a, b) => a + (Number(b.maxScore) || 0), 0), items: nextItems };
      })
    );
  };

  const removeItem = (setter: React.Dispatch<React.SetStateAction<AwardCriteriaSection[]>>, sIdx: number, iIdx: number) => {
    setter((prev) =>
      prev.map((sec, si) => {
        if (si !== sIdx) return sec;
        const nextItems = sec.items.filter((_, ii) => ii !== iIdx);
        return { ...sec, maxPoints: nextItems.reduce((a, b) => a + (Number(b.maxScore) || 0), 0), items: nextItems };
      })
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const baseElig = resolveAwardEligibility(round.eligibility_config, round.year);
      await onSave({
        eligibility_config: { ...baseElig, stage1_pass_score: stage1PassScore },
        stage1_criteria_config: s1,
        stage2_criteria_config: s2,
        award_tiers_config: tiers,
      });
    } finally {
      setSaving(false);
    }
  };

  const renderCriteriaEditor = (
    list: AwardCriteriaSection[],
    setter: React.Dispatch<React.SetStateAction<AwardCriteriaSection[]>>,
    prefix: string,
    totalMax: number
  ) => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-slate-700">
          รวมคะแนนเต็มปัจจุบัน: <span className={totalMax === 100 ? 'text-emerald-700' : 'text-amber-700'}>{totalMax} / 100 คะแนน</span>
        </p>
        {!locked && (
          <button
            type="button"
            onClick={() => {
              if (prefix === '') { setS1(JSON.parse(JSON.stringify(AWARD_CRITERIA_SECTIONS))); setStage1PassScore(65); }
              else { setS2(JSON.parse(JSON.stringify(AWARD_STAGE2_CRITERIA_SECTIONS))); setTiers(JSON.parse(JSON.stringify(DEFAULT_AWARD_TIERS_2570))); }
            }}
            className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /><span>รีเซ็ตเป็นเกณฑ์มาตรฐานปี 2570</span>
          </button>
        )}
      </div>
      {list.map((sec, sIdx) => (
        <div key={sec.step} className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <input type="text" disabled={locked} value={sec.title} onChange={(e) => setter((prev) => prev.map((x, idx) => (idx === sIdx ? { ...x, title: e.target.value } : x)))} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold text-slate-900 disabled:bg-slate-50" />
            {!locked && (
              <button type="button" onClick={() => addItem(setter, prefix, sIdx)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100">
                <Plus className="h-3.5 w-3.5" /><span>เพิ่มข้อย่อย</span>
              </button>
            )}
          </div>
          {sec.items.map((item, iIdx) => (
            <div key={item.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input type="text" disabled={locked} value={item.title} onChange={(e) => updateList(setter, sIdx, iIdx, { title: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold sm:col-span-7 disabled:bg-slate-100" />
                <input type="number" disabled={locked} min={1} max={100} value={item.maxScore} onFocus={(e) => e.target.select()} onChange={(e) => updateList(setter, sIdx, iIdx, { maxScore: Math.max(1, Number(e.target.value) || 1), allowedScores: undefined })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold sm:col-span-2 disabled:bg-slate-100" />
                <select disabled={locked} value={String(item.scoreStep || 1)} onChange={(e) => updateList(setter, sIdx, iIdx, { scoreStep: Number(e.target.value), allowedScores: undefined })} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-2 disabled:bg-slate-100">
                  <option value="1">ทีละ 1</option>
                  <option value="0.5">ทีละ 0.5</option>
                </select>
                {!locked && (
                  <div className="flex justify-end sm:col-span-1">
                    <button type="button" onClick={() => removeItem(setter, sIdx, iIdx)} title="ลบข้อย่อย" aria-label="ลบข้อย่อย" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
              <textarea rows={2} disabled={locked} placeholder="คำอธิบายเกณฑ์คะแนนย่อย (แยก 1 บรรทัดต่อ 1 ข้อ)" value={(item.rubric || []).join('\n')} onChange={(e) => updateList(setter, sIdx, iIdx, { rubric: e.target.value.split('\n').filter((l) => l.trim().length > 0) })} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 disabled:bg-slate-100" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      {hasSubs && !locked && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>รอบปี {round.year} มีศูนย์ส่งใบสมัครแล้ว {(round.submission_count || 0).toLocaleString('th-TH')} แห่ง ควรหลีกเลี่ยงการลบหรือเปลี่ยนคะแนนเต็มของข้อย่อย</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setSectionTab('stage1')} className={`min-h-10 rounded-xl px-4 py-2 text-xs font-bold ${sectionTab === 'stage1' ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-700'}`}>
            2.1 ขั้นที่ 1 เกณฑ์เอกสาร ({s1Max}/100)
          </button>
          <button type="button" onClick={() => setSectionTab('stage2')} className={`min-h-10 rounded-xl px-4 py-2 text-xs font-bold ${sectionTab === 'stage2' ? 'bg-blue-600 text-white' : 'border border-slate-200 bg-white text-slate-700'}`}>
            2.2 ขั้นที่ 2 Site Visit Review ({s2Max}/100) & ระดับรางวัล
          </button>
        </div>

        {!locked && (
          <button type="button" disabled={saving} onClick={handleSave} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>บันทึกเกณฑ์ตัวชี้วัดปี {round.year}</span>
          </button>
        )}
      </div>

      {sectionTab === 'stage1' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
            <div className="space-y-0.5 text-xs text-blue-950">
              <p className="font-bold">เกณฑ์คะแนนผ่านขั้นที่ 1 (เกณฑ์เอกสาร) เพื่อเข้าสู่รอบ Site Visit Review</p>
              <p className="text-blue-800">ศูนย์ที่ได้คะแนนประเมินเอกสารเฉลี่ยไม่ต่ำกว่าเกณฑ์นี้จะผ่านเข้าสู่ขั้นที่ 2 โดยอัตโนมัติ</p>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-blue-950">
              <span>คะแนนขั้นต่ำ:</span>
              <input type="number" min={0} max={100} step="0.5" disabled={locked} value={stage1PassScore} onFocus={(e) => e.target.select()} onChange={(e) => setStage1PassScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className="w-24 rounded-xl border border-blue-300 bg-white px-3 py-2 text-base font-bold text-blue-900 disabled:bg-slate-100" />
              <span>/ {s1Max}</span>
            </label>
          </div>
          {renderCriteriaEditor(s1, setS1, '', s1Max)}
        </div>
      )}

      {sectionTab === 'stage2' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
            <p className="mb-2.5 text-xs font-bold text-amber-950">เกณฑ์ระดับรางวัลจากคะแนนขั้นที่ 2 Site Visit Review (เต็ม {s2Max} คะแนน)</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {tiers.map((t, idx) => (
                <label key={t.key} className="space-y-1 rounded-xl border border-amber-200 bg-white p-3 text-xs font-bold text-slate-800">
                  <span>{t.label} (คะแนนขั้นต่ำ)</span>
                  <input type="number" min={0} max={100} disabled={locked} value={t.minScore} onFocus={(e) => e.target.select()} onChange={(e) => setTiers((prev) => prev.map((x, i) => (i === idx ? { ...x, minScore: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } : x)))} className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-base font-bold text-amber-900 disabled:bg-slate-100" />
                </label>
              ))}
            </div>
          </div>
          {renderCriteriaEditor(s2, setS2, 'sv_', s2Max)}
        </div>
      )}
    </div>
  );
}
