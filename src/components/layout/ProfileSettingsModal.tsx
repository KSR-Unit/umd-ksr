'use client';

import React, { useState, useEffect } from 'react';
import { UserCheck, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/domain';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useFeedback } from '@/components/ui/ToastProvider';
import { CenterContactProfileSection } from './CenterContactProfileSection';
import { PersonalCommitteeProfileSection } from './PersonalCommitteeProfileSection';
import { StaffProfileReadOnlyView } from './StaffProfileReadOnlyView';

interface ProfileSettingsModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSaved: () => Promise<void>;
}

export function ProfileSettingsModal({ open, onClose, profile, onSaved }: ProfileSettingsModalProps) {
  const isStaffAccount = profile.role === 'admin' || profile.role === 'subadmin';
  const [linkedCommittee, setLinkedCommittee] = useState(false);
  const [isPresident, setIsPresident] = useState(false);
  const [fullName, setFullName] = useState(profile.name || '-');
  const [roleLabel, setRoleLabel] = useState(profile.role === 'user' ? 'คณะทำงานศูนย์ไกล่เกลี่ยฯ' : profile.role);
  const [maskedId, setMaskedId] = useState('ยังไม่ระบุ');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('-');
  const [photoUrl, setPhotoUrl] = useState('');
  const [initialPhotoUrl, setInitialPhotoUrl] = useState('');
  const [centerName, setCenterName] = useState('');
  const [centerPhone, setCenterPhone] = useState('');
  const [centerEmail, setCenterEmail] = useState('');
  const [allKsrUrl, setAllKsrUrl] = useState('https://all-ksr.vercel.app');
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [editingCenterPhone, setEditingCenterPhone] = useState(false);
  const [editingCenterEmail, setEditingCenterEmail] = useState(false);
  const [saving, setSaving] = useState(false);
  const { toast } = useFeedback();

  useEffect(() => {
    if (!open) return;
    setShowPhotoUpload(false);
    setEditingPhone(false);
    setEditingEmail(false);
    setEditingCenterPhone(false);
    setEditingCenterEmail(false);
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session?.access_token) return;
      fetch('/api/committee/my-profile', { headers: { Authorization: `Bearer ${session.access_token}` } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          setLinkedCommittee(Boolean(d.found));
          setIsPresident(Boolean(d.isPresident));
          setFullName(d.fullName || profile.name || '-');
          setRoleLabel(d.role || 'คณะทำงาน');
          setMaskedId(d.maskedCitizenId || 'ยังไม่ระบุ');
          setPhone(d.phone || '');
          setEmail(d.email || '');
          setAddress(d.address || '-');
          const loadedPhoto = d.isStaff ? d.avatarUrl || profile.avatar_url || '' : d.photoUrl || '';
          setPhotoUrl(loadedPhoto);
          setInitialPhotoUrl(loadedPhoto);
          setCenterName(d.centerName || '');
          setCenterPhone(d.centerPhone || '');
          setCenterEmail(d.centerEmail || '');
          if (d.allKsrUrl) setAllKsrUrl(d.allKsrUrl);
        })
        .catch(() => {});
    });
  }, [profile, open]);

  const photoChanged = photoUrl.trim() !== initialPhotoUrl.trim();
  const isEditing = editingPhone || editingEmail || photoChanged || editingCenterPhone || editingCenterEmail;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: Record<string, string> = {};
    if (editingPhone) {
      const clean = phone.replace(/\D/g, '');
      if (clean && !/^0[0-9]{9}$/.test(clean)) { toast('เบอร์โทรศัพท์มือถือส่วนตัวต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0', 'error'); return; }
      payload.phone = clean;
    }
    if (editingEmail) {
      const clean = email.trim().toLowerCase();
      if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) { toast('รูปแบบอีเมลส่วนตัวไม่ถูกต้อง', 'error'); return; }
      payload.email = clean;
    }
    if (photoChanged) payload.photoUrl = photoUrl.trim();
    if (editingCenterPhone) {
      const clean = centerPhone.replace(/\D/g, '');
      if (clean && !/^0[0-9]{8,9}$/.test(clean)) { toast('เบอร์โทรศัพท์กลางศูนย์ต้องเป็นตัวเลข 9–10 หลักขึ้นต้นด้วย 0', 'error'); return; }
      payload.centerPhone = clean;
    }
    if (editingCenterEmail) {
      const clean = centerEmail.trim().toLowerCase();
      if (clean && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) { toast('รูปแบบอีเมลกลางศูนย์ไม่ถูกต้อง', 'error'); return; }
      payload.centerEmail = clean;
    }

    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/committee/my-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ');
      await onSaved();
      toast('บันทึกข้อมูลโปรไฟล์ลงฐานทะเบียนศูนย์เรียบร้อยแล้ว');
      onClose();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog open={open} onClose={onClose} title="โปรไฟล์ผู้ใช้งาน" subtitle={`รหัส: ${profile.center_code || profile.unit_code || '-'}`} maxWidthClass="max-w-md">
      {isStaffAccount ? (
        <StaffProfileReadOnlyView
          fullName={fullName} roleLabel={roleLabel} phone={phone} email={email}
          photoUrl={photoUrl} allKsrUrl={allKsrUrl} onClose={onClose}
        />
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          {linkedCommittee && (
            <PersonalCommitteeProfileSection
              userId={profile.id} fullName={fullName} roleLabel={roleLabel} maskedId={maskedId} address={address}
              phone={phone} email={email} photoUrl={photoUrl} showPhotoUpload={showPhotoUpload}
              editingPhone={editingPhone} editingEmail={editingEmail}
              onTogglePhotoUpload={() => setShowPhotoUpload((v) => !v)} onChangePhotoUrl={setPhotoUrl}
              onStartEditPhone={() => setEditingPhone(true)} onStartEditEmail={() => setEditingEmail(true)}
              onChangePhone={setPhone} onChangeEmail={setEmail}
            />
          )}

          {isPresident && (
            <CenterContactProfileSection
              centerName={centerName} centerPhone={centerPhone} centerEmail={centerEmail}
              editingCenterPhone={editingCenterPhone} editingCenterEmail={editingCenterEmail}
              onStartEditPhone={() => setEditingCenterPhone(true)} onStartEditEmail={() => setEditingCenterEmail(true)}
              onChangePhone={setCenterPhone} onChangeEmail={setCenterEmail}
            />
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
      )}
    </ModalDialog>
  );
}
