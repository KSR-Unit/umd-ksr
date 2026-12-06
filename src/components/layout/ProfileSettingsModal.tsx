'use client';

import React, { useState, useEffect } from 'react';
import { UserCheck, Loader2 } from 'lucide-react';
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

function mask3x3(raw?: string | null): string {
  const d = (raw || '').replace(/\D/g, '');
  if (d.length !== 13) return 'ยังไม่ระบุ';
  return `${d.slice(0, 3)}xxxxxxx${d.slice(10, 13)}`;
}

export function ProfileSettingsModal({
  open,
  onClose,
  profile,
  onSaved,
}: ProfileSettingsModalProps) {
  const [phone, setPhone] = useState(profile.phone || '');
  const [address, setAddress] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const { toast } = useFeedback();

  useEffect(() => {
    setPhone(profile.phone || '');
  }, [profile, open]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone && !/^0[0-9]{9}$/.test(cleanPhone)) {
      toast('เบอร์โทรศัพท์มือถือต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0', 'error');
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from('app_user_profiles')
      .update({
        phone: cleanPhone || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile.id);

    setSaving(false);
    if (error) {
      toast(`บันทึกไม่สำเร็จ: ${error.message}`, 'error');
    } else {
      await onSaved();
      toast('บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว');
      onClose();
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="โปรไฟล์ผู้ใช้งาน"
      subtitle={`รหัสศูนย์: ${profile.unit_code || '-'}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-700">
          <p><strong>ชื่อ - สกุล:</strong> {profile.name || '-'}</p>
          <p><strong>ตำแหน่ง / บทบาท:</strong> {profile.role === 'user' ? 'คณะทำงานศูนย์ไกล่เกลี่ยฯ' : profile.role}</p>
          <p><strong>เลขบัตรประชาชน:</strong> <code className="rounded bg-white px-1.5 py-0.5 font-semibold">{mask3x3(profile.chairman_national_id)}</code></p>
        </div>

        <HybridFileField
          label="รูปภาพโปรไฟล์คณะทำงาน (เตรียมรองรับแสดงในผังองค์กร)"
          value={photoUrl}
          onChange={setPhotoUrl}
          folderPrefix="committee_avatar"
          userId={profile.id}
        />

        <div className="space-y-1">
          <label htmlFor="prof-phone" className="block text-sm font-semibold text-slate-800">
            เบอร์โทรศัพท์มือถือ (10 หลัก)
          </label>
          <input
            id="prof-phone"
            type="tel"
            maxLength={10}
            pattern="0[0-9]{9}"
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
            placeholder="เช่น 0812345678"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 px-4 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="prof-addr" className="block text-sm font-semibold text-slate-800">
            ที่อยู่ (เตรียมเชื่อมต่อข้อมูลจากทะเบียนศูนย์ฯ)
          </label>
          <textarea
            id="prof-addr"
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="ที่อยู่ตามทะเบียน (กำลังเตรียมเชื่อมต่อข้อมูลจากฝั่งเจ้าหน้าที่)"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
          >
            ปิด
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <UserCheck className="h-4 w-4" aria-hidden="true" />}
            <span>{saving ? 'กำลังบันทึก...' : 'บันทึกโปรไฟล์'}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
