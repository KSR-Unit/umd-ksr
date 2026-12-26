import { useMemo, useState, type ReactNode } from 'react';
import { THAI_PROVINCES } from '@/config/provinces';
import { VENUE_CATEGORIES, type VenueCategory } from '@/config/venueOptions';
import type { MasterCenter } from '@/types/staffCenters';

interface Props {
  form: Partial<MasterCenter>;
  editing: boolean;
  lockArea?: boolean;
  centerCode?: ReactNode;
  districts: string[];
  subdistricts: string[];
  postcodes: string[];
  venueCategories?: VenueCategory[];
  onChange: (values: Partial<MasterCenter>) => void;
}

export function CenterLocationFields({
  form,
  editing,
  lockArea = false,
  districts,
  subdistricts,
  postcodes,
  venueCategories,
  onChange,
  centerCode,
}: Props) {
  const categories = venueCategories && venueCategories.length > 0 ? venueCategories : VENUE_CATEGORIES;
  const [customOrgMode, setCustomOrgMode] = useState(false);

  const orgOptions = useMemo(() => {
    const matched = categories.find((c) => c.venueType === form.venue_type);
    const list = matched ? [...matched.organizations] : [];
    if (form.organization_type && !list.includes(form.organization_type)) {
      list.unshift(form.organization_type);
    }
    if (!list.includes('อื่นๆ (ระบุเอง)')) {
      list.push('อื่นๆ (ระบุเอง)');
    }
    return list;
  }, [categories, form.venue_type, form.organization_type]);

  const showCustomOrgInput =
    customOrgMode ||
    form.venue_type === 'อื่นๆ' ||
    form.organization_type === 'อื่นๆ' ||
    form.organization_type === 'อื่นๆ (ระบุเอง)';

  return (
    <section aria-labelledby="mc-location" className="space-y-3 rounded-xl border border-slate-200 p-3">
      <h2 id="mc-location" className="text-sm font-bold">ข้อมูลศูนย์และสถานที่ตั้ง</h2>
      <div className="space-y-1">
        <label htmlFor="mc-name" className="block text-sm font-semibold text-slate-800">
          {editing ? (
            <>ชื่อศูนย์ไกล่เกลี่ย <span className="text-red-600">*</span></>
          ) : (
            'ชื่อสถานที่ตั้ง / ชื่อเรียกศูนย์'
          )}
        </label>
        <input
          id="mc-name"
          required={editing}
          placeholder={editing ? undefined : 'เช่น อบต.หนองกุงใหญ่, สถานีตำรวจภูธร... (เว้นว่างได้)'}
          value={form.name || ''}
          onChange={(e) => onChange({ name: e.target.value })}
          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="mc-venue" className="block text-sm font-semibold text-slate-800">ประเภทสถานที่ตั้ง</label>
          <select
            id="mc-venue"
            value={form.venue_type || ''}
            onChange={(e) => {
              setCustomOrgMode(e.target.value === 'อื่นๆ');
              onChange({ venue_type: e.target.value, organization_type: '' });
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base"
          >
            <option value="">-- เลือกประเภทสถานที่ --</option>
            {categories.map((c) => <option key={c.venueType} value={c.venueType}>{c.venueType}</option>)}
            {form.venue_type && !categories.some((c) => c.venueType === form.venue_type) && (
              <option value={form.venue_type}>{form.venue_type}</option>
            )}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-org" className="block text-sm font-semibold text-slate-800">ลักษณะสถานที่</label>
          <select
            id="mc-org"
            disabled={!form.venue_type}
            value={customOrgMode ? 'อื่นๆ (ระบุเอง)' : (form.organization_type || '')}
            onChange={(e) => {
              const val = e.target.value;
              if (val === 'อื่นๆ (ระบุเอง)') {
                setCustomOrgMode(true);
                onChange({ organization_type: '' });
              } else {
                setCustomOrgMode(false);
                onChange({ organization_type: val });
              }
            }}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base disabled:bg-slate-100 disabled:text-slate-400"
          >
            <option value="">{form.venue_type ? '-- เลือกลักษณะสถานที่ --' : '-- เลือกประเภทสถานที่ก่อน --'}</option>
            {orgOptions.map((org) => <option key={org} value={org}>{org}</option>)}
          </select>
        </div>
      </div>

      {showCustomOrgInput && (
        <div className="space-y-1">
          <label htmlFor="mc-org-custom" className="block text-xs font-semibold text-blue-800">ระบุลักษณะสถานที่ตั้งเพิ่มเติม</label>
          <input
            id="mc-org-custom"
            placeholder="พิมพ์ระบุชื่อลักษณะสถานที่..."
            value={form.organization_type === 'อื่นๆ' ? '' : (form.organization_type || '')}
            onChange={(e) => onChange({ organization_type: e.target.value })}
            className="w-full rounded-xl border border-blue-300 bg-blue-50/40 px-3.5 py-2.5 text-base"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-1">
          <label htmlFor="mc-addr" className="block text-xs font-semibold text-slate-800">เลขที่</label>
          <input id="mc-addr" value={form.address_no || ''} onChange={(e) => onChange({ address_no: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-moo" className="block text-xs font-semibold text-slate-800">หมู่</label>
          <input id="mc-moo" value={form.moo || ''} onChange={(e) => onChange({ moo: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-bldg" className="block text-xs font-semibold text-slate-800">อาคาร / หมู่บ้าน</label>
          <input id="mc-bldg" value={form.village_or_building || ''} onChange={(e) => onChange({ village_or_building: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-road" className="block text-xs font-semibold text-slate-800">ตรอก / ซอย / ถนน</label>
          <input id="mc-road" value={form.road_soi || ''} onChange={(e) => onChange({ road_soi: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="space-y-1">
          <label htmlFor="mc-prov" className="block text-xs font-semibold text-slate-800">จังหวัด <span className="text-red-600">*</span></label>
          <select id="mc-prov" required disabled={lockArea} value={form.province || ''} onChange={(e) => onChange({ province: e.target.value, district: '', subdistrict: '', postcode: '' })} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500">
            <option value="">-- เลือกจังหวัด --</option>
            {THAI_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-dist" className="block text-xs font-semibold text-slate-800">อำเภอ/เขต</label>
          <input id="mc-dist" list="mc-dist-list" disabled={lockArea} value={form.district || ''} onChange={(e) => onChange({ district: e.target.value, subdistrict: '', postcode: '' })} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
          <datalist id="mc-dist-list">{districts.map((d) => <option key={d} value={d} />)}</datalist>
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-sub" className="block text-xs font-semibold text-slate-800">ตำบล/แขวง</label>
          <input id="mc-sub" list="mc-sub-list" disabled={lockArea} value={form.subdistrict || ''} onChange={(e) => onChange({ subdistrict: e.target.value, postcode: '' })} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
          <datalist id="mc-sub-list">{subdistricts.map((s) => <option key={s} value={s} />)}</datalist>
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-post" className="block text-xs font-semibold text-slate-800">รหัสไปรษณีย์</label>
          <select id="mc-post" value={form.postcode || ''} onChange={(e) => onChange({ postcode: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base">
            <option value="">-- เลือก --</option>
            {postcodes.map((pc) => <option key={pc} value={pc}>{pc}</option>)}
          </select>
        </div>
      </div>

      {lockArea && (
        <p className="text-[11px] font-medium text-slate-500">
          ล็อกพื้นที่ตามประกาศนายทะเบียน หากต้องการแก้ไขให้กดปลดล็อกข้อมูลทางทะเบียนด้านล่าง
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="mc-phone" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์กลางของศูนย์ฯ</label>
          <input id="mc-phone" type="tel" maxLength={10} pattern="0[0-9]{8,9}" placeholder="เช่น 0812345678" inputMode="tel" value={form.phone || ''} onChange={(e) => onChange({ phone: e.target.value.replace(/\D/g, '') })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-email" className="block text-sm font-semibold text-slate-800">อีเมลกลางของศูนย์ฯ (ถ้ามี)</label>
          <input id="mc-email" type="email" inputMode="email" placeholder="เช่น center@example.com" value={form.email || ''} onChange={(e) => onChange({ email: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
        </div>
      </div>
      {centerCode}
    </section>
  );
}
