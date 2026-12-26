import { Lock, Unlock } from 'lucide-react';
import type { MasterCenter } from '@/types/staffCenters';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { OrderDriveLinkField } from './OrderDriveLinkField';
import { deriveOwnerRefCode } from '@/utils/registrarDocFormatters';
import { isPendingCenterStatus, isReadyCenterStatus } from '@/config/centerStandards';

interface Props {
  form: Partial<MasterCenter>;
  userId: string;
  isRegistered?: boolean;
  isSuperAdmin?: boolean;
  unlockRegistry?: boolean;
  onToggleUnlockRegistry?: () => void;
  unlockCenterCode?: boolean;
  onToggleUnlockCenterCode?: () => void;
  onChange: (values: Partial<MasterCenter>) => void;
}

const THAI_MONTH_MAP: Record<string, number> = {
  'มกราคม': 1, 'ม.ค.': 1, 'กุมภาพันธ์': 2, 'ก.พ.': 2, 'มีนาคม': 3, 'มี.ค.': 3,
  'เมษายน': 4, 'เม.ย.': 4, 'พฤษภาคม': 5, 'พ.ค.': 5, 'มิถุนายน': 6, 'มิ.ย.': 6,
  'กรกฎาคม': 7, 'ก.ค.': 7, 'สิงหาคม': 8, 'ส.ค.': 8, 'กันยายน': 9, 'ก.ย.': 9,
  'ตุลาคม': 10, 'ต.ค.': 10, 'พฤศจิกายน': 11, 'พ.ย.': 11, 'ธันวาคม': 12, 'ธ.ค.': 12,
};

const STANDARD_STATUSES = ['รอตรวจตั้ง', 'พร้อมขึ้นทะเบียน', 'ขึ้นทะเบียนแล้ว', 'ยุติ'];

export function toIsoFromBeParts(day?: string | null, month?: string | null, year?: string | null): string {
  const d = parseInt(String(day || '').trim(), 10);
  const rawM = String(month || '').trim();
  const m = THAI_MONTH_MAP[rawM] || parseInt(rawM, 10);
  let y = parseInt(String(year || '').trim(), 10);
  if (!d || !m || !y || m < 1 || m > 12 || d < 1 || d > 31) return '';
  if (y > 2400) y -= 543;
  if (y < 1900 || y > 2600) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function toBePartsFromIso(iso: string) {
  if (!iso) return { day: null, month: null, year: null };
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return { day: null, month: null, year: null };
  return {
    day: String(parseInt(d, 10)),
    month: String(parseInt(m, 10)),
    year: String(parseInt(y, 10) + 543),
  };
}

export function CenterRegistryFields({
  form,
  userId,
  isRegistered = false,
  isSuperAdmin = false,
  unlockRegistry = false,
  onToggleUnlockRegistry,
  unlockCenterCode = false,
  onToggleUnlockCenterCode,
  onChange,
}: Props) {
  const signedIso = toIsoFromBeParts(form.order_date_day, form.order_date_month, form.order_date_year);
  const rawSignedText = [form.order_date_day, form.order_date_month, form.order_date_year].filter(Boolean).join(' ');
  const currentStatus = form.status || 'รอตรวจตั้ง';
  const isPreRegistration = isPendingCenterStatus(currentStatus) || isReadyCenterStatus(currentStatus);
  const autoOwnerRef = deriveOwnerRefCode(form.center_code);
  const codeLocked = isRegistered && (!isSuperAdmin || !unlockCenterCode);
  const orderFieldsLocked = isRegistered && !unlockRegistry;

  const orderFieldsContent = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="space-y-1">
          <label htmlFor="mc-batch" className="block text-sm font-semibold text-slate-800">ประกาศ/คำสั่ง ครั้งที่</label>
          <input id="mc-batch" placeholder="เช่น 9/2569" value={form.registration_batch_no || ''} onChange={(e) => onChange({ registration_batch_no: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-ordno" className="block text-sm font-semibold text-slate-800">เลขที่คำสั่งตั้งศูนย์</label>
          <input
            id="mc-ordno"
            placeholder="เช่น 281"
            value={form.order_no || ''}
            onChange={(e) => {
              const v = e.target.value;
              const m = v.match(/^([^/]+)\/(25\d{2})$/);
              if (m) onChange({ order_no: m[1].trim(), order_year: m[2] });
              else onChange({ order_no: v });
            }}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-ordyr" className="block text-sm font-semibold text-slate-800">ปีคำสั่ง (พ.ศ.)</label>
          <input id="mc-ordyr" inputMode="numeric" maxLength={4} placeholder="เช่น 2569" value={form.order_year || ''} onFocus={(e) => e.target.select()} onChange={(e) => onChange({ order_year: e.target.value.replace(/\D/g, '').slice(0, 4) })} className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500" />
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-orddate" className="block text-sm font-semibold text-slate-800">วันที่นายทะเบียนลงนาม</label>
          <input
            id="mc-orddate"
            type="date"
            value={signedIso}
            onChange={(e) => {
              const parts = toBePartsFromIso(e.target.value);
              onChange({ order_date_day: parts.day, order_date_month: parts.month, order_date_year: parts.year });
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
          />
          {rawSignedText && !signedIso && <span className="block text-xs text-slate-500">ข้อมูลเดิม: {rawSignedText}</span>}
        </div>
      </div>

      <OrderDriveLinkField category="establishment" label="ลิงก์ประกาศ/คำสั่งจัดตั้งศูนย์ (Google Drive)" value={form.order_pdf_url || ''} onChange={(url) => onChange({ order_pdf_url: url })} />
    </div>
  );

  return (
    <fieldset className="space-y-4 rounded-xl border border-slate-200 p-3">
      <legend className="px-1 text-sm font-bold">ข้อมูลรหัสทะเบียนและเอกสารศูนย์</legend>

      {isRegistered && onToggleUnlockRegistry && (
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${unlockRegistry ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-slate-200 bg-slate-50 text-slate-700'}`}>
          <span className="font-semibold">
            {unlockRegistry
              ? 'ปลดล็อกข้อมูลทางทะเบียนแล้ว (พื้นที่, วันที่คำขอ, เลขประกาศ/คำสั่ง)'
              : 'ข้อมูลทางทะเบียนและเลขคำสั่งถูกล็อกเพื่อความปลอดภัย'}
          </span>
          <button
            type="button"
            onClick={onToggleUnlockRegistry}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1 font-bold ${unlockRegistry ? 'border-amber-400 bg-white text-amber-900 hover:bg-amber-100' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'}`}
          >
            {unlockRegistry ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            <span>{unlockRegistry ? 'ล็อกข้อมูลทางทะเบียนกลับ' : 'ปลดล็อกแก้ไขข้อมูลทางทะเบียนและคำสั่ง'}</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1">
            <label htmlFor="mc-code" className="block text-sm font-semibold text-slate-800">เลขทะเบียนศูนย์ <span className="text-red-600">*</span></label>
            {isRegistered && isSuperAdmin && onToggleUnlockCenterCode && (
              <button
                type="button"
                onClick={onToggleUnlockCenterCode}
                className="text-[11px] font-bold text-blue-700 hover:underline"
              >
                {unlockCenterCode ? 'ล็อกรหัสศูนย์' : 'ปลดล็อกแก้รหัสศูนย์'}
              </button>
            )}
          </div>
          <input
            id="mc-code"
            required
            disabled={codeLocked}
            value={form.center_code || ''}
            onChange={(e) => onChange({ center_code: e.target.value })}
            placeholder="เช่น ศกช.กส 130501"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
          />
          {isRegistered && (
            <p className="text-[11px] text-slate-500">ผูกกับประกาศ บัญชีศูนย์ และรายงานผล</p>
          )}
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-owner-ref" className="block text-sm font-semibold text-slate-800">เลขประจำของเจ้าของเรื่อง</label>
          <input
            id="mc-owner-ref"
            readOnly
            disabled
            value={autoOwnerRef}
            className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-base text-slate-600"
          />
          <p className="text-[11px] text-slate-500">คำนวณอัตโนมัติจากรหัสศูนย์</p>
        </div>
        <div className="space-y-1">
          <label htmlFor="mc-status" className="block text-sm font-semibold text-slate-800">สถานะศูนย์</label>
          <select
            id="mc-status"
            disabled={!isSuperAdmin || !unlockRegistry}
            value={currentStatus}
            onChange={(e) => onChange({ status: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600"
          >
            {!STANDARD_STATUSES.includes(currentStatus) && <option value={currentStatus}>{currentStatus}</option>}
            {STANDARD_STATUSES.map((st) => {
              const lockReady = st === 'พร้อมขึ้นทะเบียน' && (!form.has_qualification || !form.is_score_passed) && currentStatus !== 'พร้อมขึ้นทะเบียน';
              return (
                <option key={st} value={st} disabled={lockReady}>
                  {lockReady ? `${st} (ต้องตรวจคณะทำงานและประเมินตั้งศูนย์ผ่านก่อน)` : st}
                </option>
              );
            })}
          </select>
          <p className="text-[11px] text-slate-500">เปลี่ยนอัตโนมัติตามขั้นตอนระบบ</p>
        </div>
      </div>

      <HybridFileField label="รูปถ่ายป้ายศูนย์ / สถานที่ตั้ง (ถ้ามี)" value={form.photo_url || ''} onChange={(url) => onChange({ photo_url: url })} folderPrefix="staff_centers" userId={userId} compact />

      {isPreRegistration ? (
        <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
          <summary className="cursor-pointer font-bold text-slate-700">
            ส่วนเลขประกาศและคำสั่ง (ปกติไม่ต้องกรอกที่นี่ ระบบจะให้กรอกรวมเป็นชุดเมื่อศูนย์ผ่านเกณฑ์แล้ว)
          </summary>
          <div className="mt-3">{orderFieldsContent}</div>
        </details>
      ) : orderFieldsLocked ? (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-slate-500">กดปุ่มปลดล็อกข้อมูลทางทะเบียนด้านบนหากต้องการแก้ไขเลขประกาศ/คำสั่ง</p>
          <fieldset disabled className="space-y-4 disabled:opacity-80">
            {orderFieldsContent}
          </fieldset>
        </div>
      ) : (
        orderFieldsContent
      )}
    </fieldset>
  );
}
