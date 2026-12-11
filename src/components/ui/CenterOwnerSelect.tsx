'use client';

import React, { useEffect, useState, useId } from 'react';
import { Building2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/domain';
import { formatCenterFullName } from '@/utils/formatters';

interface CenterOwnerSelectProps {
  currentProfile: UserProfile | null;
  value: string;
  onChange: (userId: string, unitCode: string, centerName: string) => void;
}

/**
 * ตัวเลือกศูนย์เจ้าของข้อมูล (แสดงเฉพาะ Admin ส่วนกลาง และ Sub-Admin จังหวัด)
 */
interface CenterOption {
  id: string;
  center_code: string;
  name: string;
  province: string;
  district: string;
  subdistrict: string;
}

const ownerCache = new Map<string, CenterOption[]>();

export function CenterOwnerSelect({ currentProfile, value, onChange }: CenterOwnerSelectProps) {
  const [centers, setCenters] = useState<CenterOption[]>(() =>
    currentProfile ? ownerCache.get(currentProfile.id) || [] : []
  );
  const [selectedCode, setSelectedCode] = useState('');
  const selectId = useId();

  const canSelect = currentProfile?.role === 'admin' || currentProfile?.role === 'subadmin';

  useEffect(() => {
    if (!canSelect || !currentProfile) return;
    const cached = ownerCache.get(currentProfile.id);
    if (cached) {
      setCenters(cached);
      return;
    }
    let active = true;
    let q = supabase
      .from('mediation_centers')
      .select('id, center_code, name, province, district, subdistrict')
      .or('termination_order_no.is.null,termination_order_no.eq.')
      .order('province', { ascending: true })
      .order('center_code', { ascending: true })
      .limit(1000);

    const centralGroup = (currentProfile as { central_group?: string }).central_group;
    if (currentProfile.role === 'subadmin' && currentProfile.province) {
      q = q.eq('province', currentProfile.province);
    } else if (centralGroup) {
      q = q.eq('province', 'กรุงเทพมหานคร');
    }

    q.then(({ data }) => {
      if (active && data) {
        const list = (data as CenterOption[]).filter((c) => Boolean(c.center_code));
        ownerCache.set(currentProfile.id, list);
        setCenters(list);
      }
    });
    return () => {
      active = false;
    };
  }, [canSelect, currentProfile]);

  if (!canSelect) return null;

  return (
    <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
      <label htmlFor={selectId} className="mb-1.5 flex items-center gap-2 text-sm font-bold text-blue-900">
        <Building2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
        <span>บันทึกในนามศูนย์ไกล่เกลี่ย / หน่วยงาน</span>
      </label>
      <select
        id={selectId}
        value={selectedCode}
        onChange={(e) => {
          const code = e.target.value;
          setSelectedCode(code);
          const picked = centers.find((c) => c.center_code === code);
          if (picked && currentProfile) {
            onChange(currentProfile.id, picked.center_code, formatCenterFullName(picked));
          } else if (currentProfile) {
            onChange(currentProfile.id, currentProfile.unit_code, currentProfile.name || '');
          }
        }}
        className="w-full rounded-xl border border-blue-200 bg-white px-3.5 py-3 text-base font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
      >
        <option value="">-- เลือกศูนย์ไกล่เกลี่ย (หรือบันทึกในนามตนเอง) --</option>
        {centers.map((c) => (
          <option key={c.id} value={c.center_code}>
            [{c.center_code}] {formatCenterFullName(c)}
          </option>
        ))}
      </select>
    </div>
  );
}
