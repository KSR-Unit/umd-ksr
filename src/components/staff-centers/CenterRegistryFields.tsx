import type { MasterCenter } from '@/types/staffCenters';
import { HybridFileField } from '@/components/ui/HybridFileField';

interface Props {
  form: Partial<MasterCenter>;
  userId: string;
  onChange: (values: Partial<MasterCenter>) => void;
}

export function CenterRegistryFields({ form, userId, onChange }: Props) {
  return (
    <fieldset className="space-y-4 rounded-xl border border-slate-200 p-3">
      <legend className="px-1 text-sm font-bold">ข้อมูลทะเบียนศูนย์</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="mc-code" className="block text-sm font-semibold text-slate-800">รหัสศูนย์ <span className="text-red-600">*</span></label>
            <input id="mc-code" required value={form.center_code || ''} onChange={(e) => onChange({ center_code: e.target.value })} placeholder="เช่น ศกช.นย 010301" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-status" className="block text-sm font-semibold text-slate-800">สถานะศูนย์</label>
            <select id="mc-status" value={form.status || 'รอตรวจตั้ง'} onChange={(e) => onChange({ status: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base">
              <option value="รอตรวจตั้ง">รอตรวจตั้ง</option>
              <option value="ขึ้นทะเบียนแล้ว">ขึ้นทะเบียนแล้ว</option>
              <option value="ยุติ">ยุติ</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="mc-ordno" className="block text-sm font-semibold text-slate-800">เลขคำสั่งตั้งศูนย์</label>
            <input id="mc-ordno" value={form.order_no || ''} onChange={(e) => onChange({ order_no: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="mc-ordyr" className="block text-sm font-semibold text-slate-800">ปีคำสั่งตั้งศูนย์</label>
            <input id="mc-ordyr" value={form.order_year || ''} onChange={(e) => onChange({ order_year: e.target.value })} placeholder="2569" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
        </div>

        <HybridFileField label="รูปถ่ายป้ายศูนย์ / คำสั่งจัดตั้ง" value={form.photo_url || ''} onChange={(url) => onChange({ photo_url: url })} folderPrefix="staff_centers" userId={userId} />

        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 space-y-3">
          <p className="text-xs font-bold text-rose-800">กรณีคำสั่งยุบ / ยกเลิกศูนย์ (เว้นว่างหากยังเปิดใช้งาน)</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input aria-label="เลขคำสั่งยุติ" placeholder="เลขคำสั่งยุติ" value={form.termination_order_no || ''} onChange={(e) => onChange({ termination_order_no: e.target.value })} className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm" />
            <input aria-label="ปีคำสั่งยุติ" placeholder="ปี พ.ศ." value={form.termination_order_year || ''} onChange={(e) => onChange({ termination_order_year: e.target.value })} className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm" />
            <input aria-label="วันที่ยุติ" placeholder="วันที่คำสั่งยุติ" value={form.termination_date || ''} onChange={(e) => onChange({ termination_date: e.target.value })} className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm" />
          </div>
        </div>

    </fieldset>
  );
}
