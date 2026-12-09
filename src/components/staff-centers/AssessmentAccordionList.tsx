'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ClipboardCheck } from 'lucide-react';
import { ESTABLISHMENT_DOMAINS, ANNUAL_DOMAINS } from '@/config/centerStandards';
import { LEGACY_35_DOMAINS } from '@/config/legacyAssessmentStandards';
import type { CenterAssessment } from '@/types/staffCenters';

interface AssessmentAccordionListProps {
  assessments: CenterAssessment[];
}

export function AssessmentAccordionList({ assessments }: AssessmentAccordionListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [openDomains, setOpenDomains] = useState<Record<string, boolean>>({});

  const toggleDomain = (key: string) => {
    setOpenDomains((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const sorted = useMemo(() => {
    return [...assessments].sort((a, b) => {
      if (a.assessment_type === 'establishment' && b.assessment_type !== 'establishment') return -1;
      if (a.assessment_type !== 'establishment' && b.assessment_type === 'establishment') return 1;
      return Number(a.fiscal_year || 0) - Number(b.fiscal_year || 0);
    });
  }, [assessments]);

  if (sorted.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
        <ClipboardCheck className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
        <p className="mt-2">ยังไม่มีผลประเมินมาตรฐาน</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sorted.map((a) => {
        const isEst = a.assessment_type === 'establishment';
        const isOpen = expandedId === a.id;
        const raw = (a.raw_data || {}) as Record<string, any>;
        const domains = raw.legacy_format === 'old' ? LEGACY_35_DOMAINS : (isEst ? ESTABLISHMENT_DOMAINS : ANNUAL_DOMAINS);
        const scores = (raw.scores || {}) as Record<string, number>;
        const totalScore = typeof raw.total_score === 'number' ? raw.total_score : null;
        const notes = typeof raw.notes === 'string' ? raw.notes : '';
        const yearMatch = String(raw.round || raw.assessed_at || '').match(/(25\d{2}|20\d{2})/);
        const displayYear = a.fiscal_year || (yearMatch ? String(Number(yearMatch[1]) < 2400 ? Number(yearMatch[1]) + 543 : yearMatch[1]) : '-');

        return (
          <div key={a.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-blue-300">
            <button
              type="button"
              onClick={() => setExpandedId(isOpen ? null : a.id)}
              className="flex w-full items-center justify-between gap-3 p-4 text-left"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      isEst ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'
                    }`}
                  >
                    {isEst ? 'ตรวจตั้ง' : 'ประเมินประจำปี'}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">
                    ปีงบประมาณ พ.ศ. {displayYear}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900">
                  {a.grade_tier || '-'}
                  {totalScore !== null && (
                    <span className="ml-2 font-semibold text-blue-700">
                      ({Number.isInteger(totalScore) ? totalScore : totalScore.toFixed(2)} / 100 คะแนน)
                    </span>
                  )}
                </p>
              </div>
              <span className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                {isOpen ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
              </span>
            </button>

            {isOpen && (
              <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 p-4">
                {Object.keys(scores).length === 0 && (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    ข้อมูลนำเข้าจากระบบเดิม (มีเฉพาะระดับผลประเมิน ยังไม่มีคะแนนรายตัวชี้วัด)
                  </p>
                )}
                {domains.map((dom) => {
                  const rawSum = dom.indicators.reduce((sum, ind) => sum + (Number(scores[ind.code]) || 0), 0);
                  const maxSum = dom.indicators.reduce((sum, ind) => sum + ind.maxScore, 0);
                  const weighted = maxSum > 0 ? (rawSum * dom.weight) / maxSum : 0;
                  const domKey = `${a.id}:${dom.id}`;
                  const isDomOpen = Boolean(openDomains[domKey]);

                  return (
                    <div key={dom.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <button
                        type="button"
                        onClick={() => toggleDomain(domKey)}
                        className="flex w-full items-center justify-between gap-2 p-3 text-left hover:bg-slate-50"
                      >
                        <p className="text-xs font-bold text-slate-900">{dom.title}</p>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="text-xs font-bold text-blue-700">
                            {Number.isInteger(weighted) ? weighted : weighted.toFixed(2)} / {dom.weight} คะแนน
                          </span>
                          {isDomOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                        </div>
                      </button>
                      {isDomOpen && (
                        <div className="divide-y divide-slate-100 border-t border-slate-100 px-3 py-2">
                          {dom.indicators.map((ind) => {
                            const val = scores[ind.code];
                            return (
                              <div key={ind.code} className="flex items-start justify-between gap-3 py-1.5 text-xs">
                                <span className="text-slate-700">
                                  <span className="font-semibold text-slate-900">{ind.code}</span> {ind.label}
                                </span>
                                <span className="shrink-0 font-bold text-slate-900">
                                  {typeof val === 'number' ? `${val} / ${ind.maxScore}` : '-'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
                {notes && (
                  <p className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600">
                    <span className="font-bold text-slate-800">หมายเหตุ:</span> {notes}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
