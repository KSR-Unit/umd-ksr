'use client';

import React from 'react';
import { Camera, Pencil, Plus, UserCircle2 } from 'lucide-react';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { toDisplayImageUrl } from '@/utils/imageUrl';

interface Props {
  userId: string;
  fullName: string;
  roleLabel: string;
  maskedId: string;
  address: string;
  phone: string;
  email: string;
  photoUrl: string;
  showPhotoUpload: boolean;
  editingPhone: boolean;
  editingEmail: boolean;
  onTogglePhotoUpload: () => void;
  onChangePhotoUrl: (url: string) => void;
  onStartEditPhone: () => void;
  onStartEditEmail: () => void;
  onChangePhone: (v: string) => void;
  onChangeEmail: (v: string) => void;
}

export function PersonalCommitteeProfileSection({
  userId,
  fullName,
  roleLabel,
  maskedId,
  address,
  phone,
  email,
  photoUrl,
  showPhotoUpload,
  editingPhone,
  editingEmail,
  onTogglePhotoUpload,
  onChangePhotoUrl,
  onStartEditPhone,
  onStartEditEmail,
  onChangePhone,
  onChangeEmail,
}: Props) {
  const editBtnCls =
    'inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100';

  return (
    <>
      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onTogglePhotoUpload}
          className="group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-slate-200 bg-slate-50 text-slate-400 hover:border-blue-400"
          title="แตะเพื่อแก้ไขรูปโปรไฟล์"
        >
          {photoUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={toDisplayImageUrl(photoUrl, 'w320')} alt="รูปโปรไฟล์" className="h-full w-full object-cover" />
          ) : (
            <UserCircle2 className="h-16 w-16" aria-hidden="true" />
          )}
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/50 py-1 text-[10px] font-bold text-white opacity-90">
            <Camera className="mr-1 h-3 w-3" aria-hidden="true" />เปลี่ยนรูป
          </span>
        </button>
      </div>

      {showPhotoUpload && (
        <HybridFileField label="อัปโหลดรูปภาพ หรือวางลิงก์รูปโปรไฟล์" value={photoUrl} onChange={onChangePhotoUrl} folderPrefix="committee_avatar" userId={userId} />
      )}

      <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
        <p className="text-xs font-bold text-slate-500">ข้อมูลส่วนตัวคณะทำงาน</p>
        <p><strong>เลขบัตรประชาชน:</strong> <code className="rounded bg-white px-1.5 py-0.5 font-bold">{maskedId}</code></p>
        <p><strong>ชื่อ - สกุล:</strong> {fullName}</p>
        <p><strong>ตำแหน่ง:</strong> {roleLabel}</p>
        <p><strong>ที่อยู่:</strong> {address}</p>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <p><strong>เบอร์มือถือส่วนตัว:</strong> {phone || 'ยังไม่ระบุ'}</p>
          {!editingPhone && (
            <button type="button" onClick={onStartEditPhone} className={editBtnCls}>
              <Pencil className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /><span>แก้ไข</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <p className="min-w-0 truncate"><strong>อีเมลส่วนตัว:</strong> {email || <span className="text-slate-400">ยังไม่ระบุ</span>}</p>
          {!editingEmail && (
            <button type="button" onClick={onStartEditEmail} className={editBtnCls}>
              {email ? <Pencil className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />}
              <span>{email ? 'แก้ไข' : 'เพิ่มอีเมล'}</span>
            </button>
          )}
        </div>
      </div>

      {editingPhone && (
        <div className="space-y-1">
          <label htmlFor="prof-phone" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์มือถือส่วนตัว (10 หลัก)</label>
          <input
            id="prof-phone" type="tel" maxLength={10} pattern="0[0-9]{9}" inputMode="tel" autoComplete="tel"
            value={phone} onChange={(e) => onChangePhone(e.target.value.replace(/\D/g, ''))} placeholder="เช่น 0812345678"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
      )}

      {editingEmail && (
        <div className="space-y-1">
          <label htmlFor="prof-email" className="block text-sm font-semibold text-slate-800">อีเมลส่วนตัว (ถ้ามี)</label>
          <input
            id="prof-email" type="email" inputMode="email" autoComplete="email"
            value={email} onChange={(e) => onChangeEmail(e.target.value)} placeholder="เช่น example@gmail.com"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>
      )}
    </>
  );
}
