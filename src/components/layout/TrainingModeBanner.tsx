'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Eye, GraduationCap, RotateCcw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import type { TrainingViewMode } from '@/types/domain';
import { isTrainingEnv } from '@/utils/env';

const VIEW_MODES: { id: TrainingViewMode; label: string }[] = [
  { id: 'admin', label: 'เจ้าหน้าที่กลุ่มงาน' },
  { id: 'subadmin', label: 'เจ้าหน้าที่จังหวัด' },
  { id: 'president', label: 'ประธานคณะทำงาน' },
  { id: 'member', label: 'คณะทำงาน' },
];

export function TrainingModeBanner() {
  const [show, setShow] = useState(false);
  const { trainingSim } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    setShow(isTrainingEnv());
  }, []);

  if (!show) return null;

  if (!trainingSim.enabled) {
    return (
      <div
        role="status"
        className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-100 px-3 py-1.5 text-center text-xs font-bold text-amber-950"
      >
        <GraduationCap className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
        <span>โหมดห้องฝึกอบรม — ข้อมูลที่บันทึกหรือแก้ไขในเว็บนี้เป็นข้อมูลซ้อมมือ ไม่กระทบระบบใช้งานจริง</span>
      </div>
    );
  }

  const isSimulating = trainingSim.mode !== 'admin';

  const handleSwitchMode = (nextMode: TrainingViewMode) => {
    trainingSim.setMode(nextMode);
    if ((nextMode === 'president' || nextMode === 'member') && (pathname.startsWith('/staff-centers') || pathname.startsWith('/dashboard/tracking'))) {
      router.push('/dashboard');
    } else if (nextMode === 'subadmin' && pathname.startsWith('/staff-centers')) {
      router.push('/dashboard/tracking');
    }
  };

  return (
    <div
      role="region"
      aria-label="แถบสลับมุมมองสาธิตสำหรับวิทยากร"
      className={`sticky top-0 z-50 shrink-0 border-b px-3 py-1.5 text-xs transition-colors ${
        isSimulating
          ? 'border-orange-300 bg-orange-100 text-orange-950'
          : 'border-amber-300 bg-amber-100 text-amber-950'
      }`}
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold">
          <Eye className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
          <span>โหมดวิทยากร (ห้องฝึกอบรม) :</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex flex-wrap rounded-lg border border-amber-300 bg-white/80 p-0.5 shadow-2xs">
            {VIEW_MODES.map((m) => {
              const active = trainingSim.mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSwitchMode(m.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                    active
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-amber-50 hover:text-slate-950'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {trainingSim.mode === 'subadmin' && trainingSim.provinces.length > 0 && (
            <select
              aria-label="เลือกจังหวัดที่ต้องการจำลองมุมมอง"
              value={trainingSim.selectedProvince}
              onChange={(e) => trainingSim.setSelectedProvince(e.target.value)}
              className="max-w-[190px] rounded-lg border border-orange-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {trainingSim.provinces.map((prov) => (
                <option key={prov} value={prov}>
                  จ.{prov}
                </option>
              ))}
            </select>
          )}

          {(trainingSim.mode === 'president' || trainingSim.mode === 'member') &&
            trainingSim.centers.length > 0 && (
              <select
                aria-label="เลือกศูนย์ตัวอย่างสำหรับสาธิต"
                value={trainingSim.selectedCenterId}
                onChange={(e) => trainingSim.setSelectedCenterId(e.target.value)}
                className="max-w-[260px] truncate rounded-lg border border-orange-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {trainingSim.centers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.unit_code} — {c.name || c.subdistrict || 'ศูนย์ไกล่เกลี่ยฯ'}
                    {c.hasCommittees ? ' (มีผังทำเนียบ)' : ''}
                  </option>
                ))}
              </select>
            )}

          {isSimulating && (
            <button
              type="button"
              onClick={trainingSim.resetToAdmin}
              className="inline-flex items-center gap-1 rounded-lg border border-orange-400 bg-orange-700 px-2.5 py-1 text-xs font-bold text-white shadow-2xs hover:bg-orange-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>กลับมุมมองแอดมิน</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
