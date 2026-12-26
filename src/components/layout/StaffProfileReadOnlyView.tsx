'use client';

import React from 'react';
import { ExternalLink, UserCircle2 } from 'lucide-react';
import { toDisplayImageUrl } from '@/utils/imageUrl';

interface Props {
  fullName: string;
  roleLabel: string;
  phone: string;
  email: string;
  photoUrl: string;
  allKsrUrl: string;
  onClose: () => void;
}

export function StaffProfileReadOnlyView({
  fullName,
  roleLabel,
  phone,
  email,
  photoUrl,
  allKsrUrl,
  onClose,
}: Props) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center">
        <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-slate-200 bg-slate-50 text-slate-400">
          {photoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={toDisplayImageUrl(photoUrl, 'w320')} alt="รูปโปรไฟล์เจ้าหน้าที่" className="h-full w-full object-cover" />
          ) : (
            <UserCircle2 className="h-16 w-16" aria-hidden="true" />
          )}
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
        <p><strong>ชื่อ - สกุล:</strong> {fullName}</p>
        <p><strong>หน่วยงาน / สิทธิ์:</strong> {roleLabel}</p>
        <p><strong>เบอร์โทรศัพท์:</strong> {phone || 'ยังไม่ระบุ'}</p>
        <p className="truncate"><strong>อีเมล:</strong> {email || 'ยังไม่ระบุ'}</p>
      </div>

      <p className="text-xs text-slate-500">
        ข้อมูลและรูปโปรไฟล์ของเจ้าหน้าที่เชื่อมต่อจากระบบ All KSR โดยอัตโนมัติ (แก้ไขได้จากแหล่งเดียวที่ระบบ All KSR)
      </p>

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">
          ปิด
        </button>
        <a
          href={allKsrUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          <span>แก้ไขโปรไฟล์ที่ All KSR</span>
        </a>
      </div>
    </div>
  );
}
