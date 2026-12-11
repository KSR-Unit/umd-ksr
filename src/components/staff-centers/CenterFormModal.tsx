'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Save, Loader2, MapPin } from 'lucide-react';
import { THAI_PROVINCES } from '@/config/provinces';
import { VENUE_CATEGORIES } from '@/config/venueOptions';
import type { MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';

interface CenterFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: MasterCenter | null;
  defaultProvince?: string;
  userId: string;
  onSave: (payload: Partial<MasterCenter>, id?: string) => Promise<void>;
}

interface GeoRow {
  district: string;
  subdistrict: string;
  postcode: string;
  dopaCode4: string;
}

interface ExistingCenterRef {
  district: string;
  subdistrict: string;
  center_code: string | null;
}

export function CenterFormModal({
  open,
  onClose,
  editing,
  defaultProvince,
  userId,
  onSave,
}: CenterFormModalProps) {
  const [form, setForm] = useState<Partial<MasterCenter>>({});
  const [geoRows, setGeoRows] = useState<GeoRow[]>([]);
  const [existingCenters, setExistingCenters] = useState<ExistingCenterRef[]>([]);
  const [provinceAbbr, setProvinceAbbr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({ ...editing });
    } else {
      setForm({
        fiscal_year: String(new Date().getFullYear() + 543),
        center_code: '',
        name: '',
        venue_type: '',
        organization_type: '',
        address_no: '',
        moo: '',
        village_or_building: '',
        road_soi: '',
        subdistrict: '',
        district: '',
        province: defaultProvince || '',
        postcode: '',
        phone: '',
        status: 'รอตรวจตั้ง',
        raw_lat_long: '',
        order_no: '',
        order_year: '',
        photo_url: '',
        termination_order_no: '',
        termination_order_year: '',
        termination_date: '',
      });
    }
  }, [open, editing, defaultProvince]);

  useEffect(() => {
    if (!open || !form.province) {
      setGeoRows([]);
      setExistingCenters([]);
      setProvinceAbbr('');
      return;
    }
    fetch(`/api/staff-centers/geo-options?province=${encodeURIComponent(form.province)}`)
      .then((r) => r.json())
      .then((d) => {
        setGeoRows(Array.isArray(d.rows) ? d.rows : []);
        setExistingCenters(Array.isArray(d.existingCenters) ? d.existingCenters : []);
        setProvinceAbbr(d.provinceAbbr || '');
      })
      .catch(() => {
        setGeoRows([]);
        setExistingCenters([]);
      });
  }, [open, form.province]);

  const districts = useMemo(
    () => [...new Set(geoRows.map((r) => r.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th')),
    [geoRows]
  );

  const subdistricts = useMemo(() => {
    const filtered = form.district ? geoRows.filter((r) => r.district === form.district) : geoRows;
    return [...new Set(filtered.map((r) => r.subdistrict).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
  }, [geoRows, form.district]);

  const postcodes = useMemo(() => {
    let filtered = geoRows;
    if (form.district) filtered = filtered.filter((r) => r.district === form.district);
    if (form.subdistrict) filtered = filtered.filter((r) => r.subdistrict === form.subdistrict);
    const list = [...new Set(filtered.map((r) => (r.postcode || '').trim()).filter(Boolean))].sort();
    if (form.postcode && !list.includes(form.postcode)) list.unshift(form.postcode);
    return list;
  }, [geoRows, form.district, form.subdistrict, form.postcode]);

  // คำนวณรหัสศูนย์อัตโนมัติ (ศกช.[ย่อจังหวัด] [อำเภอ 2][ตำบล 2][ลำดับ 2]) โดยอ้างอิงศูนย์เดิม + รหัส DOPA มหาดไทย
  useEffect(() => {
    if (!open || editing || !form.province || !form.district || !form.subdistrict) return;
    const matched = existingCenters.filter(
      (r) => r.district === form.district && r.subdistrict === form.subdistrict && r.center_code
    );
    const parsed = matched
      .map((r) => String(r.center_code || '').trim().match(/^(ศกช\.\S+\s+\d{4})(\d{2})$/))
      .filter(Boolean) as RegExpMatchArray[];

    if (parsed.length > 0) {
      const prefix = parsed[0][1];
      const maxSeq = Math.max(...parsed.map((m) => parseInt(m[2], 10) || 0));
      setForm((p) => ({ ...p, center_code: `${prefix}${String(maxSeq + 1).padStart(2, '0')}` }));
      return;
    }

    const dopaRow = geoRows.find((r) => r.district === form.district && r.subdistrict === form.subdistrict);
    if (dopaRow?.dopaCode4 && provinceAbbr) {
      setForm((p) => ({ ...p, center_code: `ศกช.${provinceAbbr} ${dopaRow.dopaCode4}01` }));
    }
  }, [open, editing, form.province, form.district, form.subdistrict, geoRows, existingCenters, provinceAbbr]);

  const orgOptions = useMemo(() => {
    const matched = VENUE_CATEGORIES.find((c) => c.venueType === form.venue_type);
    const list = matched ? [...matched.organizations] : [];
    if (form.organization_type && !list.includes(form.organization_type)) {
      list.unshift(form.organization_type);
    }
    return list;
  }, [form.venue_type, form.organization_type]);

  const parsedCoords = useMemo(() => {
    const raw = (form.raw_lat_long || '').trim();
    const m = raw.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
  }, [form.raw_lat_long]);

  const handleGetGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const lat = Number(pos.coords.latitude.toFixed(6));
      const lng = Number(pos.coords.longitude.toFixed(6));
      setForm((p) => ({ ...p, latitude: lat, longitude: lng, raw_lat_long: `${lat}, ${lng}` }));
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form, editing?.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editing ? 'แก้ไขข้อมูลศูนย์ไกล่เกลี่ยฯ' : 'ขึ้นทะเบียนศูนย์ไกล่เกลี่ยฯ ใหม่'}
      subtitle={editing?.center_code || 'บันทึกข้อมูลทะเบียนกลาง'}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="mc-code" className="block text-sm font-semibold text-slate-800">รหัสศูนย์ <span className="text-red-600">*</span></label>
            <input id="mc-code" required value={form.center_code || ''} onChange={(e) => setForm((p) => ({ ...p, center_code: e.target.value }))} placeholder="เช่น ศกช.นย 010301" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-status" className="block text-sm font-semibold text-slate-800">สถานะศูนย์</label>
            <select id="mc-status" value={form.status || 'รอตรวจตั้ง'} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base">
              <option value="รอตรวจตั้ง">รอตรวจตั้ง</option>
              <option value="ขึ้นทะเบียนแล้ว">ขึ้นทะเบียนแล้ว</option>
              <option value="ยุติ">ยุติ</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="mc-name" className="block text-sm font-semibold text-slate-800">ชื่อศูนย์ไกล่เกลี่ย <span className="text-red-600">*</span></label>
          <input id="mc-name" required value={form.name || ''} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="mc-venue" className="block text-sm font-semibold text-slate-800">ประเภทสถานที่ตั้ง</label>
            <select
              id="mc-venue"
              required
              value={form.venue_type || ''}
              onChange={(e) => setForm((p) => ({ ...p, venue_type: e.target.value, organization_type: '' }))}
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
              required
              disabled={!form.venue_type}
              value={form.organization_type || ''}
              onChange={(e) => setForm((p) => ({ ...p, organization_type: e.target.value }))}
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
            <input id="mc-addr" required value={form.address_no || ''} onChange={(e) => setForm((p) => ({ ...p, address_no: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-moo" className="block text-xs font-semibold text-slate-800">หมู่</label>
            <input id="mc-moo" required value={form.moo || ''} onChange={(e) => setForm((p) => ({ ...p, moo: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-soi" className="block text-xs font-semibold text-slate-800">ตรอก/ซอย</label>
            <input id="mc-soi" required value={form.village_or_building || ''} onChange={(e) => setForm((p) => ({ ...p, village_or_building: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-road" className="block text-xs font-semibold text-slate-800">ถนน</label>
            <input id="mc-road" required value={form.road_soi || ''} onChange={(e) => setForm((p) => ({ ...p, road_soi: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <label htmlFor="mc-prov" className="block text-xs font-semibold text-slate-800">จังหวัด <span className="text-red-600">*</span></label>
            <select id="mc-prov" required value={form.province || ''} onChange={(e) => setForm((p) => ({ ...p, province: e.target.value, district: '', subdistrict: '', postcode: '' }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">-- เลือกจังหวัด --</option>
              {THAI_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-dist" className="block text-xs font-semibold text-slate-800">อำเภอ/เขต</label>
            <input id="mc-dist" required list="mc-dist-list" value={form.district || ''} onChange={(e) => setForm((p) => ({ ...p, district: e.target.value, subdistrict: '', postcode: '' }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <datalist id="mc-dist-list">{districts.map((d) => <option key={d} value={d} />)}</datalist>
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-sub" className="block text-xs font-semibold text-slate-800">ตำบล/แขวง</label>
            <input id="mc-sub" required list="mc-sub-list" value={form.subdistrict || ''} onChange={(e) => setForm((p) => ({ ...p, subdistrict: e.target.value, postcode: '' }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            <datalist id="mc-sub-list">{subdistricts.map((s) => <option key={s} value={s} />)}</datalist>
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-post" className="block text-xs font-semibold text-slate-800">รหัสไปรษณีย์</label>
            <select id="mc-post" value={form.postcode || ''} onChange={(e) => setForm((p) => ({ ...p, postcode: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
              <option value="">-- เลือก --</option>
              {postcodes.map((pc) => <option key={pc} value={pc}>{pc}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="mc-phone" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์ของศูนย์ฯ</label>
            <input id="mc-phone" type="tel" maxLength={10} pattern="0[0-9]{9}" placeholder="เช่น 0812345678" inputMode="tel" value={form.phone || ''} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-gps" className="block text-sm font-semibold text-slate-800">พิกัดสถานที่</label>
            <div className="flex gap-2">
              <input id="mc-gps" value={form.raw_lat_long || ''} onChange={(e) => setForm((p) => ({ ...p, raw_lat_long: e.target.value }))} placeholder="13.7563, 100.5018" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
              <button type="button" onClick={handleGetGps} className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>ดึง GPS</span>
              </button>
            </div>
          </div>
        </div>

        {parsedCoords && (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex items-center justify-between border-b border-slate-200 px-3 py-1.5 text-xs">
              <span className="font-semibold text-slate-700">ตัวอย่างตำแหน่งพิกัดบนแผนที่</span>
              <a
                href={`https://www.google.com/maps?q=${parsedCoords.lat},${parsedCoords.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-blue-700 hover:underline"
              >
                เปิดดูใน Google Maps ↗
              </a>
            </div>
            <iframe
              title="ตัวอย่างตำแหน่งพิกัดศูนย์บนแผนที่"
              className="h-44 w-full border-0"
              loading="lazy"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${parsedCoords.lng - 0.004}%2C${parsedCoords.lat - 0.003}%2C${parsedCoords.lng + 0.004}%2C${parsedCoords.lat + 0.003}&layer=mapnik&marker=${parsedCoords.lat}%2C${parsedCoords.lng}`}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="mc-ordno" className="block text-sm font-semibold text-slate-800">เลขคำสั่งตั้งศูนย์</label>
            <input id="mc-ordno" value={form.order_no || ''} onChange={(e) => setForm((p) => ({ ...p, order_no: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-ordyr" className="block text-sm font-semibold text-slate-800">ปีคำสั่งตั้งศูนย์</label>
            <input id="mc-ordyr" value={form.order_year || ''} onChange={(e) => setForm((p) => ({ ...p, order_year: e.target.value }))} placeholder="2569" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
        </div>

        <HybridFileField label="รูปถ่ายป้ายศูนย์ / คำสั่งจัดตั้ง" value={form.photo_url || ''} onChange={(url) => setForm((p) => ({ ...p, photo_url: url }))} folderPrefix="staff_centers" userId={userId} />

        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 space-y-3">
          <p className="text-xs font-bold text-rose-800">กรณีคำสั่งยุบ / ยกเลิกศูนย์ (เว้นว่างหากยังเปิดใช้งาน)</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input aria-label="เลขคำสั่งยุติ" placeholder="เลขคำสั่งยุติ" value={form.termination_order_no || ''} onChange={(e) => setForm((p) => ({ ...p, termination_order_no: e.target.value }))} className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm" />
            <input aria-label="ปีคำสั่งยุติ" placeholder="ปี พ.ศ." value={form.termination_order_year || ''} onChange={(e) => setForm((p) => ({ ...p, termination_order_year: e.target.value }))} className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm" />
            <input aria-label="วันที่ยุติ" placeholder="วันที่คำสั่งยุติ" value={form.termination_date || ''} onChange={(e) => setForm((p) => ({ ...p, termination_date: e.target.value }))} className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm" />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            <span>บันทึกข้อมูลศูนย์</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
