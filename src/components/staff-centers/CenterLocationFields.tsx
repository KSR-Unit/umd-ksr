import { useMemo, type ReactNode } from 'react';
import { THAI_PROVINCES } from '@/config/provinces';
import { VENUE_CATEGORIES } from '@/config/venueOptions';
import type { MasterCenter } from '@/types/staffCenters';

interface Props {
  form: Partial<MasterCenter>;
  editing: boolean;
  centerCode?: ReactNode;
  districts: string[];
  subdistricts: string[];
  postcodes: string[];
  onChange: (values: Partial<MasterCenter>) => void;
}

export function CenterLocationFields({ form, editing, districts, subdistricts, postcodes, onChange, centerCode }: Props) {
  const orgOptions = useMemo(() => {
    const matched = VENUE_CATEGORIES.find((c) => c.venueType === form.venue_type);
    const list = matched ? [...matched.organizations] : [];
    if (form.organization_type && !list.includes(form.organization_type)) {
      list.unshift(form.organization_type);
    }
    return list;
  }, [form.venue_type, form.organization_type]);

  return (
    <section aria-labelledby="mc-location" className="space-y-3 rounded-xl border border-slate-200 p-3">
      <h2 id="mc-location" className="text-sm font-bold">ข้อมูลศูนย์และสถานที่ตั้ง</h2>
    {editing && <div className="space-y-1">
      <label htmlFor="mc-name" className="block text-sm font-semibold text-slate-800">ชื่อศูนย์ไกล่เกลี่ย <span className="text-red-600">*</span></label>
      <input id="mc-name" required value={form.name || ''} onChange={(e) => onChange({ name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
    </div>}

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <label htmlFor="mc-venue" className="block text-sm font-semibold text-slate-800">ประเภทสถานที่ตั้ง</label>
        <select
          id="mc-venue"
          value={form.venue_type || ''}
          onChange={(e) => onChange({ venue_type: e.target.value, organization_type: '' })}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
        >
          <option value="">-- เลือกประเภทสถานที่ --</option>
          {VENUE_CATEGORIES.map((c) => <option key={c.venueType} value={c.venueType}>{c.venueType}</option>)}
          {form.venue_type && !VENUE_CATEGORIES.some((c) => c.venueType === form.venue_type) && (
            <option value={form.venue_type}>{form.venue_type}</option>
          )}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="mc-org" className="block text-sm font-semibold text-slate-800">ลักษณะสถานที่</label>
        <select
          id="mc-org"
          disabled={!form.venue_type}
          value={form.organization_type || ''}
          onChange={(e) => onChange({ organization_type: e.target.value })}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base disabled:bg-slate-100 disabled:text-slate-400"
        >
          <option value="">{form.venue_type ? '-- เลือกลักษณะสถานที่ --' : '-- เลือกประเภทสถานที่ก่อน --'}</option>
          {orgOptions.map((org) => <option key={org} value={org}>{org}</option>)}
        </select>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="space-y-1">
        <label htmlFor="mc-addr" className="block text-xs font-semibold text-slate-800">เลขที่</label>
        <input id="mc-addr" value={form.address_no || ''} onChange={(e) => onChange({ address_no: e.target.value })} className="w-full rounded-xl border border-slate-300 min-h-11 px-3 py-2 text-base" />
      </div>
      <div className="space-y-1">
        <label htmlFor="mc-moo" className="block text-xs font-semibold text-slate-800">หมู่</label>
        <input id="mc-moo" value={form.moo || ''} onChange={(e) => onChange({ moo: e.target.value })} className="w-full rounded-xl border border-slate-300 min-h-11 px-3 py-2 text-base" />
      </div>
      <div className="space-y-1">
        <label htmlFor="mc-soi" className="block text-xs font-semibold text-slate-800">ตรอก/ซอย</label>
        <input id="mc-soi" value={form.village_or_building || ''} onChange={(e) => onChange({ village_or_building: e.target.value })} className="w-full rounded-xl border border-slate-300 min-h-11 px-3 py-2 text-base" />
      </div>
      <div className="space-y-1">
        <label htmlFor="mc-road" className="block text-xs font-semibold text-slate-800">ถนน</label>
        <input id="mc-road" value={form.road_soi || ''} onChange={(e) => onChange({ road_soi: e.target.value })} className="w-full rounded-xl border border-slate-300 min-h-11 px-3 py-2 text-base" />
      </div>
    </div>

    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="space-y-1">
        <label htmlFor="mc-prov" className="block text-xs font-semibold text-slate-800">จังหวัด <span className="text-red-600">*</span></label>
        <select id="mc-prov" required value={form.province || ''} onChange={(e) => onChange({ province: e.target.value, district: '', subdistrict: '', postcode: '' })} className="w-full rounded-xl border border-slate-300 bg-white min-h-11 px-3 py-2 text-base">
          <option value="">-- เลือกจังหวัด --</option>
          {THAI_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor="mc-dist" className="block text-xs font-semibold text-slate-800">อำเภอ/เขต</label>
        <input id="mc-dist" list="mc-dist-list" value={form.district || ''} onChange={(e) => onChange({ district: e.target.value, subdistrict: '', postcode: '' })} className="w-full rounded-xl border border-slate-300 min-h-11 px-3 py-2 text-base" />
        <datalist id="mc-dist-list">{districts.map((d) => <option key={d} value={d} />)}</datalist>
      </div>
      <div className="space-y-1">
        <label htmlFor="mc-sub" className="block text-xs font-semibold text-slate-800">ตำบล/แขวง</label>
        <input id="mc-sub" list="mc-sub-list" value={form.subdistrict || ''} onChange={(e) => onChange({ subdistrict: e.target.value, postcode: '' })} className="w-full rounded-xl border border-slate-300 min-h-11 px-3 py-2 text-base" />
        <datalist id="mc-sub-list">{subdistricts.map((s) => <option key={s} value={s} />)}</datalist>
      </div>
      <div className="space-y-1">
        <label htmlFor="mc-post" className="block text-xs font-semibold text-slate-800">รหัสไปรษณีย์</label>
        <select id="mc-post" value={form.postcode || ''} onChange={(e) => onChange({ postcode: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-white min-h-11 px-3 py-2 text-base">
          <option value="">-- เลือก --</option>
          {postcodes.map((pc) => <option key={pc} value={pc}>{pc}</option>)}
        </select>
      </div>
    </div>

    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <label htmlFor="mc-phone" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์ของศูนย์ฯ</label>
        <input id="mc-phone" type="tel" maxLength={10} pattern="0[0-9]{9}" placeholder="เช่น 0812345678" inputMode="tel" value={form.phone || ''} onChange={(e) => onChange({ phone: e.target.value.replace(/\D/g, '') })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
      </div>
      {centerCode}
    </div>
    </section>
  );
}
