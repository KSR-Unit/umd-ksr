'use client';

import React, { useState, useEffect } from 'react';
import { UserCheck, Loader2, UserCircle2, Camera, Pencil, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/domain';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { useFeedback } from '@/components/ui/ToastProvider';

interface ProfileSettingsModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSaved: () => Promise<void>;
}

export function ProfileSettingsModal({ open, onClose, profile, onSaved }: ProfileSettingsModalProps) {
  const [fullName, setFullName] = useState(profile.name || '-');
  const [roleLabel, setRoleLabel] = useState(profile.role === 'user' ? 'คณะทำงานศูนย์ไกล่เกลี่ยฯ' : profile.role);
  const [maskedId, setMaskedId] = useState('ยังไม่ระบุ');
  const [phone, setPhone] = useState(profile.phone || '');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('-');
  const [photoUrl, setPhotoUrl] = useState('');
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [saving, setSaving] = useState(false);
  const { toast } = useFeedback();

  useEffect(() => {
    if (!open) return;
    setShowPhotoUpload(false);
    setEditingPhone(false);
    setEditingEmail(false);
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session?.access_token) return;
      fetch('/api/committee/my-profile', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          if (d.found) {
            setFullName(d.fullName || profile.name || '-');
            setRoleLabel(d.role || 'คณะทำงาน');
            setMaskedId(d.maskedCitizenId || 'ยังไม่ระบุ');
            setPhone(d.phone || profile.phone || '');
            setEmail(d.email || '');
            setAddress(d.address || '-');
          } else if (d.email !== undefined) {
            setEmail(d.email || '');
          }
        })
        .catch(() => {});
    });
  }, [profile, open]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, any> = { userId: profile.id };

    if (editingPhone) {
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone && !/^0[0-9]{9}$/.test(cleanPhone)) {
        toast('เบอร์โทรศัพท์มือถือต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0', 'error');
        return;
      }
      payload.phone = cleanPhone;
    }

    if (editingEmail) {
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        toast('รูปแบบอีเมลไม่ถูกต้อง', 'error');
        return;
      }
      payload.email = cleanEmail;
    }

    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/committee/my-profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ');
      await onSaved();
      toast('บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว');
      onClose();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const isEditing = editingPhone || editingEmail;
  const editBtnCls =
    'inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100';

  return (
    <ModalDialog open={open} onClose={onClose} title="โปรไฟล์ผู้ใช้งาน" subtitle={`รหัสศูนย์: ${profile.unit_code || '-'}`} maxWidthClass="max-w-md">
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={() => setShowPhotoUpload((v) => !v)}
            className="group relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-slate-200 bg-slate-50 text-slate-400 hover:border-blue-400"
            title="แตะเพื่อแก้ไขรูปโปรไฟล์"
          >
            {photoUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={photoUrl} alt="รูปโปรไฟล์" className="h-full w-full object-cover" />
            ) : (
              <UserCircle2 className="h-16 w-16" aria-hidden="true" />
            )}
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/50 py-1 text-[10px] font-bold text-white opacity-90">
              <Camera className="mr-1 h-3 w-3" aria-hidden="true" />เปลี่ยนรูป
            </span>
          </button>
        </div>

        {showPhotoUpload && (
          <HybridFileField label="อัปโหลดรูปภาพ หรือวางลิงก์รูปโปรไฟล์" value={photoUrl} onChange={setPhotoUrl} folderPrefix="committee_avatar" userId={profile.id} />
        )}

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
          <p><strong>เลขบัตรประชาชน:</strong> <code className="rounded bg-white px-1.5 py-0.5 font-bold">{maskedId}</code></p>
          <p><strong>ชื่อ - สกุล:</strong> {fullName}</p>
          <p><strong>ตำแหน่ง:</strong> {roleLabel}</p>
          <p><strong>ที่อยู่:</strong> {address}</p>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p><strong>เบอร์โทรศัพท์:</strong> {phone || 'ยังไม่ระบุ'}</p>
            {!editingPhone && (
              <button type="button" onClick={() => setEditingPhone(true)} aria-label="แก้ไขเบอร์โทรศัพท์" className={editBtnCls}>
                <Pencil className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /><span>แก้ไข</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="min-w-0 truncate">
              <strong>อีเมล:</strong> {email || <span className="text-slate-400">ยังไม่ระบุ</span>}
            </p>
            {!editingEmail && (
              <button type="button" onClick={() => setEditingEmail(true)} aria-label={email ? 'แก้ไขอีเมล' : 'เพิ่มอีเมล'} className={editBtnCls}>
                {email ? <Pencil className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />}
                <span>{email ? 'แก้ไข' : 'เพิ่มอีเมล'}</span>
              </button>
            )}
          </div>
        </div>

        {editingPhone && (
          <div className="space-y-1">
            <label htmlFor="prof-phone" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์มือถือใหม่ (10 หลัก)</label>
            <input
              id="prof-phone" type="tel" maxLength={10} pattern="0[0-9]{9}" inputMode="tel" autoComplete="tel"
              value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="เช่น 0812345678"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        )}

        {editingEmail && (
          <div className="space-y-1">
            <label htmlFor="prof-email" className="block text-sm font-semibold text-slate-800">อีเมลส่วนตัว (ถ้ามี)</label>
            <input
              id="prof-email" type="email" inputMode="email" autoComplete="email"
              value={email} onChange={(e) => setEmail(e.target.value)} placeholder="เช่น example@gmail.com (เว้นว่างได้หากไม่มี)"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ปิด</button>
          {isEditing && (
            <button type="submit" disabled={saving} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <UserCheck className="h-4 w-4" aria-hidden="true" />}
              <span>{saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}</span>
            </button>
          )}
        </div>
      </form>
    </ModalDialog>
  );
}
