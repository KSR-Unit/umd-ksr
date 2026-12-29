'use client';

import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Clock, FileEdit } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { formatThaiArea } from '@/utils/formatThaiArea';

interface EligibleCenterRow {
  unit_code: string;
  name: string;
  location: string;
  grade: string;
  gradeScore: number;
  appStatus: 'Submitted' | 'Draft' | 'None';
  appScore: number | null;
}

export function AssessmentProvinceView({
  province,
  defaultYear,
}: {
  province: string;
  defaultYear: string;
}) {
  const [selectedYear, setSelectedYear] = useState(defaultYear || '2570');
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<EligibleCenterRow[]>([]);

  const baseYr = parseInt(defaultYear || '2570', 10) || 2570;
  const yearOptions = [String(baseYr - 1), String(baseYr), String(baseYr + 1)];

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const gradeYears = selectedYear === '2569' ? ['2569', '2568'] : [selectedYear];
      const [{ data: grades }, { data: centers }, { data: apps }] = await Promise.all([
        supabase
          .from('mediation_center_grades')
          .select('unit_code, grade, score, year')
          .in('year', gradeYears)
          .order('year', { ascending: false }),
        supabase
          .from('mediation_centers')
          .select('center_code, name, subdistrict, district, province')
          .eq('province', province),
        supabase
          .from('mediation_self_assessments')
          .select('unit_code, status, total_score')
          .eq('year', selectedYear),
      ]);

      if (!active) return;
      const centerMap = new Map(
        (centers || []).map((c) => [String(c.center_code || '').trim().toUpperCase(), c])
      );
      const appMap = new Map(
        (apps || []).map((a) => [String(a.unit_code || '').trim().toUpperCase(), a])
      );

      const seenCodes = new Set<string>();
      const list: EligibleCenterRow[] = [];
      (grades || []).forEach((g) => {
        const code = String(g.unit_code || '').trim().toUpperCase();
        if (seenCodes.has(code)) return;
        const center = centerMap.get(code);
        if (!center) return;
        seenCodes.add(code);
        const app = appMap.get(code);
        list.push({
          unit_code: center.center_code,
          name: center.name || center.center_code,
          location: formatThaiArea(center.subdistrict, center.district, center.province, true),
          grade: g.grade || 'ระดับดีเด่น A',
          gradeScore: Number(g.score) || 0,
          appStatus: app?.status === 'Submitted' ? 'Submitted' : app?.status === 'Draft' ? 'Draft' : 'None',
          appScore: app ? Number(app.total_score) : null,
        });
      });

      setRows(list);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [province, selectedYear]);

  const submittedCount = rows.filter((r) => r.appStatus === 'Submitted').length;
  const provTitle = formatThaiArea(null, null, province, false);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            ศูนย์ที่มีสิทธิ์สมัครองค์กรต้นแบบ ({provTitle})
          </h2>
          <p className="text-xs text-slate-600">
            ทั้งหมด {rows.length.toLocaleString('th-TH')} ศูนย์ • สมัครแล้ว {submittedCount.toLocaleString('th-TH')} ศูนย์
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="prov-year" className="text-xs font-bold text-slate-700">ปีที่สมัคร:</label>
          <select
            id="prov-year"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-semibold text-slate-900 sm:text-sm"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>ปีงบประมาณ {y}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message={`กำลังโหลดรายชื่อศูนย์ที่มีสิทธิ์ใน${provTitle}...`} />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          ยังไม่มีศูนย์ที่ได้รับอนุมัติสิทธิ์สมัครองค์กรต้นแบบในปี {selectedYear} สำหรับ{provTitle}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.map((r) => (
            <div key={r.unit_code} className="flex flex-col justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-slate-900">{r.unit_code}</p>
                    <p className="text-xs text-slate-600">{r.location}</p>
                  </div>
                </div>
                {r.appStatus === 'Submitted' ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />สมัครแล้ว ({r.appScore !== null ? (Number.isInteger(r.appScore) ? r.appScore : r.appScore.toFixed(2)) : 0}/100)
                  </span>
                ) : r.appStatus === 'Draft' ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                    <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />ฉบับร่าง
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />ยังไม่สมัคร
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                เกรดที่ได้รับอนุมัติ: <strong>{r.grade}</strong> ({Number.isInteger(r.gradeScore) ? r.gradeScore : r.gradeScore.toFixed(2)} คะแนน)
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
