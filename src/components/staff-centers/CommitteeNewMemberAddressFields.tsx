'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';

export interface MemberAddressDraft {
  address_no: string;
  moo: string;
  village_or_building: string;
  road_soi: string;
  province: string;
  district: string;
  subdistrict: string;
  postcode: string;
}

interface GeoRow {
  district: string;
  subdistrict: string;
  postcode: string;
}

interface Props {
  value: MemberAddressDraft;
  onChange: (patch: Partial<MemberAddressDraft>) => void;
}

export function CommitteeNewMemberAddressFields({ value, onChange }: Props) {
  const [geoRows, setGeoRows] = useState<GeoRow[]>([]);
  const isBkk = value.province === 'กรุงเทพมหานคร';

  useEffect(() => {
    if (!value.province) {
      setGeoRows([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data: sess } = await supabase.auth.getSession();
        const res = await fetch(
          `/api/staff-centers/geo-options?province=${encodeURIComponent(value.province)}`,
          { headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` } }
        );
        const json = await res.json();
        if (!cancelled) setGeoRows(Array.isArray(json.rows) ? json.rows : []);
      } catch {
        if (!cancelled) setGeoRows([]);
      }
    })();
    return () => { cancelled = true; };
  }, [value.province]);

  const districts = useMemo(
    () => Array.from(new Set(geoRows.map((r) => r.district))).sort((a, b) => a.localeCompare(b, 'th')),
    [geoRows]
  );

  const subdistricts = useMemo(
    () =>
      Array.from(new Set(geoRows.filter((r) => !value.district || r.district === value.district).map((r) => r.subdistrict))).sort(
        (a, b) => a.localeCompare(b, 'th')
      ),
    [geoRows, value.district]
  );

  const handleSubdistrictChange = (sub: string) => {
    const match = geoRows.find((r) => r.subdistrict === sub && (!value.district || r.district === value.district));
    onChange({ subdistrict: sub, ...(match?.postcode ? { postcode: match.postcode } : {}) });
  };

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
      <p className="text-[11px] font-bold text-slate-700">ที่อยู่ของคณะทำงาน (ตามบัตรประชาชน / ที่ติดต่อได้)</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <input aria-label="บ้านเลขที่" placeholder="บ้านเลขที่" value={value.address_no} onChange={(e) => onChange({ address_no: e.target.value })} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base" />
        <input aria-label="หมู่ที่" placeholder="หมู่ที่" value={value.moo} onChange={(e) => onChange({ moo: e.target.value })} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base" />
        <input aria-label="หมู่บ้าน/อาคาร" placeholder="หมู่บ้าน/อาคาร" value={value.village_or_building} onChange={(e) => onChange({ village_or_building: e.target.value })} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base" />
        <input aria-label="ตรอก/ซอย/ถนน" placeholder="ตรอก/ซอย/ถนน" value={value.road_soi} onChange={(e) => onChange({ road_soi: e.target.value })} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base" />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <select
          aria-label="จังหวัดที่อยู่คณะทำงาน"
          value={value.province}
          onChange={(e) => onChange({ province: e.target.value, district: '', subdistrict: '', postcode: '' })}
          className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium"
        >
          <option value="">-- จังหวัด --</option>
          {THAI_PROVINCES.map((p) => <option key={p} value={p}>{formatProvinceLabel(p)}</option>)}
        </select>
        <select
          aria-label={isBkk ? 'เขต' : 'อำเภอ'}
          value={value.district}
          onChange={(e) => onChange({ district: e.target.value, subdistrict: '', postcode: '' })}
          className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium"
        >
          <option value="">-- {isBkk ? 'เขต' : 'อำเภอ'} --</option>
          {value.district && !districts.includes(value.district) && <option value={value.district}>{value.district}</option>}
          {districts.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select
          aria-label={isBkk ? 'แขวง' : 'ตำบล'}
          value={value.subdistrict}
          onChange={(e) => handleSubdistrictChange(e.target.value)}
          className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium"
        >
          <option value="">-- {isBkk ? 'แขวง' : 'ตำบล'} --</option>
          {value.subdistrict && !subdistricts.includes(value.subdistrict) && <option value={value.subdistrict}>{value.subdistrict}</option>}
          {subdistricts.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input
          aria-label="รหัสไปรษณีย์"
          inputMode="numeric"
          maxLength={5}
          placeholder="รหัสไปรษณีย์"
          value={value.postcode}
          onChange={(e) => onChange({ postcode: e.target.value.replace(/\D/g, '').slice(0, 5) })}
          className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base"
        />
      </div>
    </div>
  );
}
