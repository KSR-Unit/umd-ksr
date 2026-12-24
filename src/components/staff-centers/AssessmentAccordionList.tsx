'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ClipboardCheck, Lock, Pencil, Trash2 } from 'lucide-react';
import { ESTABLISHMENT_DOMAINS, ANNUAL_DOMAINS } from '@/config/centerStandards';
import { LEGACY_35_DOMAINS } from '@/config/legacyAssessmentStandards';
import { fetchRegistrySettings, getCurrentThaiFiscalYear, getDefaultRegistrySettings } from '@/services/registrySettingsService';
import type { CenterAssessment, RegistrySettings } from '@/types/staffCenters';

interface AssessmentAccordionListProps {
  assessments: CenterAssessment[];
  isSuperAdmin?: boolean;
  isCenterRegistered?: boolean;
  onEdit?: (assessment: CenterAssessment) => void;
  onDelete?: (assessment: CenterAssessment) => Promise<void>;
}

export function AssessmentAccordionList({
  assessments,
  isSuperAdmin = false,
  isCenterRegistered = false,
  onEdit,
  onDelete,
}: AssessmentAccordionListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [openDomains, setOpenDomains] = useState<Record<string, boolean>>({});
  const [settings, setSettings] = useState<RegistrySettings>(getDefaultRegistrySettings);
  const currentFy = useMemo(() => getCurrentThaiFiscalYear(), []);

  useEffect(() => {
    fetchRegistrySettings().then(setSettings).catch(() => {});
  }, []);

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
        const estDoms = settings.establishment_domains.length > 0 ? settings.establishment_domains : ESTABLISHMENT_DOMAINS;
        const annDoms = settings.annual_domains.length > 0 ? settings.annual_domains : ANNUAL_DOMAINS;
        const domains = raw.legacy_format === 'old' ? LEGACY_35_DOMAINS : (isEst ? estDoms : annDoms);
        const scores = (raw.scores || {}) as Record<string, number>;
        const totalScore = typeof raw.total_score === 'number' ? raw.total_score : null;
        const notes = typeof raw.notes === 'string' ? raw.notes : '';
        const yearMatch = String(raw.round || raw.assessed_at || '').match(/(25\d{2}|20\d{2})/);
        const displayYear = a.fiscal_year || (yearMatch ? String(Number(yearMatch[1]) < 2400 ? Number(yearMatch[1]) + 543 : yearMatch[1]) : '-');

        const yearNum = /^\d{4}$/.test(displayYear) ? Number(displayYear) : 0;
        const isLockedHistorical =
          !isSuperAdmin &&
          settings.lock_past_assessments &&
          (isEst ? isCenterRegistered : yearNum === 0 || yearNum < currentFy);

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
                {(onEdit || onDelete) && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {isLockedHistorical ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
                        <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>
                          {isEst
                            ? 'ล็อกผลตรวจตั้ง (ศูนย์ขึ้นทะเบียนแล้ว • แก้ไขได้เฉพาะผู้ดูแลระบบสูงสุด)'
                            : `ล็อกผลประเมินย้อนหลังปี ${displayYear} (แก้ไขได้เฉพาะผู้ดูแลระบบสูงสุด)`}
                        </span>
                      </span>
                    ) : (
                      <>
                        {onEdit && raw.legacy_format !== 'old' && (
                          <button
                            type="button"
                            onClick={() => onEdit(a)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>แก้ไขคะแนน / ปีงบประมาณ</span>
                          </button>
                        )}
                        {onDelete && (
                          <button
                            type="button"
                            title="ลบผลประเมินรายการนี้"
                            aria-label="ลบผลประเมินรายการนี้"
                            onClick={() => onDelete(a)}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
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

                  const yearNum = /^\d{4}$/.test(displayYear) ? Number(displayYear) : 0;
        const isLockedHistorical =
          !isSuperAdmin &&
          settings.lock_past_assessments &&
          (isEst ? isCenterRegistered : yearNum === 0 || yearNum < currentFy);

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
                            const yearNum = /^\d{4}$/.test(displayYear) ? Number(displayYear) : 0;
        const isLockedHistorical =
          !isSuperAdmin &&
          settings.lock_past_assessments &&
          (isEst ? isCenterRegistered : yearNum === 0 || yearNum < currentFy);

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
