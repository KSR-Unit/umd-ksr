'use client';

import React, { useEffect, useState } from 'react';
import { Save, Loader2, MapPin } from 'lucide-react';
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

const CENTER_TYPES = [
  'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
  'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน (สถานีตำรวจ)',
  'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน (องค์กรปกครองส่วนท้องถิ่น)',
  'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน (หน่วยงานอื่น)',
];

export function CenterFormModal({
  open,
  onClose,
  editing,
  defaultProvince,
  userId,
  onSave,
}: CenterFormModalProps) {
  const [form, setForm] = useState<Partial<MasterCenter>>({});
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
        center_type_current: CENTER_TYPES[0],
        province: defaultProvince || '',
        district: '',
        subdistrict: '',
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

        <div className="space-y-1">
          <label htmlFor="mc-type" className="block text-sm font-semibold text-slate-800">ประเภทที่ตั้งศูนย์</label>
          <select id="mc-type" value={form.center_type_current || CENTER_TYPES[0]} onChange={(e) => setForm((p) => ({ ...p, center_type_current: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base">
            {CENTER_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <label htmlFor="mc-addr" className="block text-xs font-semibold text-slate-800">ที่ตั้งเลขที่</label>
            <input id="mc-addr" value={form.address_no || ''} onChange={(e) => setForm((p) => ({ ...p, address_no: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-moo" className="block text-xs font-semibold text-slate-800">หมู่ที่</label>
            <input id="mc-moo" value={form.moo || ''} onChange={(e) => setForm((p) => ({ ...p, moo: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-road" className="block text-xs font-semibold text-slate-800">ตรอก/ซอย/ถนน</label>
            <input id="mc-road" value={form.road_soi || ''} onChange={(e) => setForm((p) => ({ ...p, road_soi: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-post" className="block text-xs font-semibold text-slate-800">รหัสไปรษณีย์</label>
            <input id="mc-post" maxLength={5} inputMode="numeric" value={form.postcode || ''} onChange={(e) => setForm((p) => ({ ...p, postcode: e.target.value.replace(/\D/g, '') }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="mc-prov" className="block text-sm font-semibold text-slate-800">จังหวัด <span className="text-red-600">*</span></label>
            <input id="mc-prov" required value={form.province || ''} onChange={(e) => setForm((p) => ({ ...p, province: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-dist" className="block text-sm font-semibold text-slate-800">อำเภอ/เขต</label>
            <input id="mc-dist" value={form.district || ''} onChange={(e) => setForm((p) => ({ ...p, district: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-sub" className="block text-sm font-semibold text-slate-800">ตำบล/แขวง</label>
            <input id="mc-sub" value={form.subdistrict || ''} onChange={(e) => setForm((p) => ({ ...p, subdistrict: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="mc-phone" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์ติดต่อ</label>
            <input id="mc-phone" type="tel" maxLength={10} pattern="0[0-9]{9}" placeholder="เช่น 0812345678" inputMode="tel" value={form.phone || ''} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <label htmlFor="mc-addr" className="block text-xs font-semibold text-slate-800">ที่ตั้งเลขที่</label>
            <input id="mc-addr" value={form.address_no || ''} onChange={(e) => setForm((p) => ({ ...p, address_no: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-moo" className="block text-xs font-semibold text-slate-800">หมู่ที่</label>
            <input id="mc-moo" value={form.moo || ''} onChange={(e) => setForm((p) => ({ ...p, moo: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-road" className="block text-xs font-semibold text-slate-800">ตรอก/ซอย/ถนน</label>
            <input id="mc-road" value={form.road_soi || ''} onChange={(e) => setForm((p) => ({ ...p, road_soi: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-post" className="block text-xs font-semibold text-slate-800">รหัสไปรษณีย์</label>
            <input id="mc-post" maxLength={5} inputMode="numeric" value={form.postcode || ''} onChange={(e) => setForm((p) => ({ ...p, postcode: e.target.value.replace(/\D/g, '') }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>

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
