'use client';

import React from 'react';
import { FolderOpen, ExternalLink, AlertTriangle, Link2 } from 'lucide-react';

export type OrderDriveCategory = 'establishment' | 'amendment' | 'extension' | 'termination';

const MAIN_VAULT_FOLDER_ID = '1G-NkYS74g6LMEdNoQj_50WyblliTmgP_';

const CATEGORY_FOLDERS: Record<OrderDriveCategory, { id: string; label: string }> = {
  establishment: {
    id: '1eIykfMdXSKyA-aZIrORjZnYv0gVW3T9P',
    label: '1. ประกาศขึ้นทะเบียน / คำสั่งแต่งตั้ง',
  },
  amendment: {
    id: '1UfOt_GLRcRI6jnfTLOfTIzLLXYgz_fFW',
    label: '2. คำสั่งแก้ไขเพิ่มเติมคณะทำงาน',
  },
  extension: {
    id: '1j93xnQ_CGEYh-NBkQ56NvvkyNxldhJHt',
    label: '3. คำสั่งแต่งตั้งคณะทำงานครบวาระ 3 ปี',
  },
  termination: {
    id: '1PYUtnzTyQt1rYyFX-PBonSQchk-QN2sy',
    label: '4. ประกาศยุบเลิกศูนย์',
  },
};

const PARENT_FOLDER_IDS = new Set([
  MAIN_VAULT_FOLDER_ID,
  ...Object.values(CATEGORY_FOLDERS).map((f) => f.id),
]);

interface OrderDriveLinkFieldProps {
  category: OrderDriveCategory;
  label: string;
  value: string;
  onChange: (url: string) => void;
}

export function OrderDriveLinkField({ category, label, value, onChange }: OrderDriveLinkFieldProps) {
  const folder = CATEGORY_FOLDERS[category];
  const categoryUrl = `https://drive.google.com/drive/folders/${folder.id}`;
  const mainVaultUrl = `https://drive.google.com/drive/folders/${MAIN_VAULT_FOLDER_ID}`;

  const trimmed = value.trim();
  const invalidScheme = Boolean(trimmed) && !/^https?:\/\//i.test(trimmed);
  const pastedParentFolder =
    Boolean(trimmed) &&
    Array.from(PARENT_FOLDER_IDS).some((pid) => trimmed.includes(pid));

  return (
    <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <Link2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
          <span>{label}</span>
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          <a
            href={categoryUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100"
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เปิดโฟลเดอร์หมวดนี้</span>
          </a>
          <a
            href={mainVaultUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>คลังหลัก (4 หมวด)</span>
          </a>
        </div>
      </div>

      <div className="flex gap-2">
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="วางลิงก์โฟลเดอร์ชุดคำสั่ง หรือลิงก์ไฟล์ PDF จาก Google Drive..."
          className={`min-h-11 flex-1 rounded-xl border bg-white px-3.5 py-2 text-base text-slate-900 ${
            invalidScheme ? 'border-rose-400 bg-rose-50' : 'border-slate-300'
          }`}
        />
        {trimmed && !invalidScheme && (
          <a
            href={trimmed}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>เปิดตรวจ</span>
          </a>
        )}
      </div>

      {invalidScheme && (
        <p className="text-xs font-semibold text-rose-700">
          รูปแบบลิงก์ไม่ถูกต้อง กรุณาวางลิงก์เต็มที่ขึ้นต้นด้วย https://
        </p>
      )}

      {pastedParentFolder && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            คุณกำลังวางลิงก์โฟลเดอร์หมวดใหญ่ แนะนำให้สร้างโฟลเดอร์ย่อยประจำครั้ง/คำสั่งภายในหมวด <strong>{folder.label}</strong> แล้วคัดลอก<strong>ลิงก์โฟลเดอร์ย่อยหรือลิงก์ไฟล์ PDF ของคำสั่งนี้</strong>มาวาง เพื่อให้กดเปิดตรงคำสั่งได้ทันที
          </span>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-slate-500">
        นำไฟล์ PDF วางลงในคลัง Google Drive หมวด <strong>{folder.label}</strong> (ไม่จำกัดขนาดไฟล์และไม่กินโควต้าระบบ) หากวางในคลังหลักสิทธิ์ดูลิงก์จะถ่ายทอดอัตโนมัติ หรือตั้งค่าแชร์เป็น &ldquo;ทุกคนที่มีลิงก์สามารถดูได้&rdquo;
      </p>
    </div>
  );
}
