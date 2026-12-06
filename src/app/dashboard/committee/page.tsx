'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Users, ShieldCheck, Pencil, CheckCircle2, AlertCircle, UserPlus, Link2, Copy } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useFeedback } from '@/components/ui/ToastProvider';
import { isValidThaiCitizenId, maskCitizenId } from '@/utils/thaiValidators';

interface CommitteeMember {
  id: string;
  title: string | null;
  first_name: string | null;
  last_name: string | null;
  committee_role: string | null;
  phone: string | null;
  citizen_id: string | null;
  auth_user_id: string | null;
  term_status: string | null;
}

function getRoleRank(role?: string | null): number {
  const r = (role || '').trim();
  if (r.includes('รองประธาน')) return 2;
  if (r.includes('ประธาน')) return 1;
  if (r.includes('เหรัญญิก')) return 3;
  if (r.includes('เลขานุการ')) return 4;
  return 5;
}

export default function CenterCommitteePage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CommitteeMember | null>(null);
  const [citizenId, setCitizenId] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [provisioningId, setProvisioningId] = useState<string | null>(null);
  const [creatingLinkId, setCreatingLinkId] = useState<string | null>(null);
  const [linkModal, setLinkModal] = useState<{ fullName: string; url: string } | null>(null);
  const [conflictModal, setConflictModal] = useState(false);
  const [newAccountInfo, setNewAccountInfo] = useState<{
    fullName: string;
    phone: string;
    citizenId: string;
    initialPassword: string;
  } | null>(null);

  const loadMembers = useCallback(async () => {
    if (!profile?.unit_code) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_my_center_committees');
      if (error) throw error;
      const rawList = (data as CommitteeMember[]) || [];
      const filtered =
        profile.role === 'user'
          ? rawList.filter(
              (m) =>
                !String(m.term_status || '').includes('หมดวาระ') &&
                !String(m.committee_role || '').includes('หมดวาระ')
            )
          : rawList;
      setMembers(filtered.sort((a, b) => getRoleRank(a.committee_role) - getRoleRank(b.committee_role)));
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดรายชื่อคณะทำงานไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile?.unit_code, profile?.role, toast]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const openEdit = (m: CommitteeMember) => {
    setEditing(m);
    setCitizenId(m.citizen_id || '');
    setPhone(m.phone || '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const cleanId = citizenId.replace(/\D/g, '');
    if (cleanId && !isValidThaiCitizenId(cleanId)) {
      toast('เลขบัตรประชาชน 13 หลักไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง', 'error');
      return;
    }
    setSaving(true);
    try {
      if (cleanId) {
        const chkRes = await fetch('/api/committee/check-citizen-id', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            committeeId: editing.id,
            citizenId: cleanId,
            firstName: editing.first_name,
            lastName: editing.last_name,
          }),
        });
        const chk = await chkRes.json();
        if (chk.conflict) {
          setConflictModal(true);
          return;
        }
      }
      const upRes = await fetch('/api/committee/update-member', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ committeeId: editing.id, citizenId: cleanId, phone: phone.trim() }),
      });
      const upJson = await upRes.json();
      if (!upRes.ok) throw new Error(upJson.error || 'บันทึกข้อมูลไม่สำเร็จ');
      toast('บันทึกข้อมูลคณะทำงานเรียบร้อยแล้ว');
      setEditing(null);
      loadMembers();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleProvision = async (m: CommitteeMember, reset = false) => {
    if (!profile?.unit_code) return;
    setProvisioningId(m.id);
    try {
      const res = await fetch('/api/committee/provision-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          committeeId: m.id,
          unitCode: profile.unit_code,
          centerName: profile.name,
          reset,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'สร้างบัญชีไม่สำเร็จ');
      if (json.alreadyExists) {
        toast('รายชื่อนี้มีบัญชีใช้งานอยู่แล้ว');
      } else {
        setNewAccountInfo({
          fullName: json.fullName,
          phone: m.phone || '-',
          citizenId: m.citizen_id || '-',
          initialPassword: json.initialPassword,
        });
        toast(json.isReset ? 'รีเซ็ตรหัสผ่านเรียบร้อยแล้ว' : 'สร้างบัญชีใช้งานเรียบร้อยแล้ว');
      }
      loadMembers();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'สร้างบัญชีไม่สำเร็จ', 'error');
    } finally {
      setProvisioningId(null);
    }
  };

  const handleCreateLink = async (m: CommitteeMember) => {
    setCreatingLinkId(m.id);
    try {
      const res = await fetch('/api/committee/create-verify-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ committeeId: m.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'สร้างลิงก์ไม่สำเร็จ');
      const fullUrl = `${window.location.origin}${json.path}`;
      setLinkModal({
        fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(),
        url: fullUrl,
      });
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'สร้างลิงก์ไม่สำเร็จ', 'error');
    } finally {
      setCreatingLinkId(null);
    }
  };

  if (!profile) return null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ทำเนียบคณะทำงานฯ</h1>
        <p className="text-sm text-slate-600">
          ตรวจสอบรายชื่อคณะทำงานในศูนย์ ({profile.unit_code || '-'}) และอัปเดตเลขบัตรประชาชน 13 หลักเพื่อรองรับบัญชีรายบุคคล
        </p>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดรายชื่อคณะทำงาน..." />
      ) : members.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-slate-500">
          <Users className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-base font-semibold text-slate-700">ยังไม่มีรายชื่อคณะทำงานในศูนย์นี้</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {members.map((m) => {
            const fullName = `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim() || '-';
            const hasId = Boolean(m.citizen_id && m.citizen_id.replace(/\D/g, '').length === 13);
            const hasPhone = /^0[0-9]{9}$/.test((m.phone || '').replace(/\D/g, ''));
            return (
              <div key={m.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-base font-bold text-slate-900">{fullName}</p>
                    {m.auth_user_id && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        มีบัญชีแล้ว
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600">{m.committee_role || 'คณะทำงาน'}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-600">
                    <span>โทร: {m.phone || '-'}</span>
                    <span className={`inline-flex items-center gap-1 font-semibold ${hasId ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {hasId ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                      บัตรประชาชน: {maskCitizenId(m.citizen_id)}
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!hasId && (
                    <button
                      type="button"
                      disabled={creatingLinkId === m.id}
                      onClick={() => handleCreateLink(m)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                    >
                      <Link2 className="h-4 w-4" aria-hidden="true" />
                      <span>{creatingLinkId === m.id ? 'กำลังสร้าง...' : 'สร้างลิงก์กรอกข้อมูล'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>{hasId ? 'แก้ไขข้อมูล' : 'กรอกเลขบัตรฯ'}</span>
                  </button>
                  {!m.auth_user_id && hasId && hasPhone && (
                    <button
                      type="button"
                      disabled={provisioningId === m.id}
                      onClick={() => handleProvision(m, false)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      <span>{provisioningId === m.id ? 'กำลังสร้าง...' : 'สร้างบัญชีใช้งาน'}</span>
                    </button>
                  )}
                  {m.auth_user_id && (
                    <button
                      type="button"
                      disabled={provisioningId === m.id}
                      onClick={() => handleProvision(m, true)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                    >
                      <span>{provisioningId === m.id ? 'กำลังรีเซ็ต...' : 'รีเซ็ตรหัสผ่าน'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ModalDialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="อัปเดตข้อมูลคณะทำงาน"
        subtitle={editing ? `${editing.title || ''}${editing.first_name || ''} ${editing.last_name || ''}`.trim() : ''}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="cm-cid" className="block text-sm font-semibold text-slate-800">เลขบัตรประชาชน 13 หลัก</label>
            <input
              id="cm-cid"
              type="text"
              inputMode="numeric"
              maxLength={13}
              disabled={Boolean(
                profile.role === 'user' &&
                editing?.citizen_id &&
                editing.citizen_id.replace(/\D/g, '').length === 13
              )}
              value={citizenId}
              onChange={(e) => setCitizenId(e.target.value.replace(/\D/g, ''))}
              placeholder="กรอกตัวเลข 13 หลัก"
              className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base disabled:bg-slate-100 disabled:text-slate-500"
            />
            {profile.role === 'user' && editing?.citizen_id && editing.citizen_id.replace(/\D/g, '').length === 13 && (
              <p className="text-xs text-amber-700">เลขบัตรประชาชนถูกล็อกแล้ว หากต้องการแก้ไขกรุณาติดต่อเจ้าหน้าที่</p>
            )}
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-tel" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์มือถือ</label>
            <input id="cm-tel" type="tel" inputMode="tel" maxLength={10} pattern="0[0-9]{9}" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="เช่น 0812345678" className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditing(null)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
            <button type="submit" disabled={saving} className="min-h-[44px] rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(newAccountInfo)}
        onClose={() => setNewAccountInfo(null)}
        title="สร้างบัญชีผู้ใช้งานสำเร็จ"
        subtitle={newAccountInfo?.fullName}
        maxWidthClass="max-w-md"
      >
        {newAccountInfo && (
          <div className="space-y-4">
            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
              <p><strong>เข้าสู่ระบบด้วยเบอร์โทร:</strong> <code className="rounded bg-white px-1.5 py-0.5 font-bold">{newAccountInfo.phone}</code></p>
              <p><strong>หรือเลขบัตรประชาชน:</strong> <code className="rounded bg-white px-1.5 py-0.5 font-bold">{newAccountInfo.citizenId}</code></p>
              <p><strong>รหัสผ่านเริ่มต้น:</strong> <code className="rounded bg-white px-1.5 py-0.5 font-bold">{newAccountInfo.initialPassword}</code></p>
            </div>
            <p className="text-xs text-slate-600">กรุณาจดหรือส่งข้อมูลนี้ให้คณะทำงานเพื่อใช้เข้าสู่ระบบ และสามารถเปลี่ยนรหัสผ่านภายหลังได้</p>
            <div className="flex justify-end">
              <button type="button" onClick={() => setNewAccountInfo(null)} className="min-h-[44px] rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white">ตกลง</button>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog
        open={conflictModal}
        onClose={() => setConflictModal(false)}
        title="ไม่สามารถบันทึกเลขบัตรประชาชนได้"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center">
            <p className="text-base font-bold text-red-900">กรุณาติดต่อเจ้าหน้าที่เพื่อตรวจสอบ</p>
          </div>
          <p className="text-sm leading-relaxed text-slate-600">
            เลขบัตรประชาชนนี้ถูกใช้งานกับข้อมูลรายชื่ออื่นในระบบแล้ว อาจเกิดจากตัวสะกดหรือช่องว่างในทะเบียนคลาดเคลื่อน กรุณาติดต่อเจ้าหน้าที่กลุ่มงานสนับสนุนศูนย์ฯ / Admin เพื่อตรวจสอบและแก้ไขข้อมูลให้ถูกต้องก่อนจึงกลับมากรอกใหม่อีกครั้ง
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setConflictModal(false)}
              className="min-h-[44px] rounded-xl bg-slate-800 px-5 py-2 text-sm font-bold text-white hover:bg-slate-900"
            >
              รับทราบ / ปิดหน้าต่าง
            </button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(linkModal)}
        onClose={() => setLinkModal(null)}
        title="ลิงก์สำหรับกรอกเลขบัตรประชาชน"
        subtitle={linkModal?.fullName}
        maxWidthClass="max-w-md"
      >
        {linkModal && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              คัดลอกลิงก์นี้ส่งให้เจ้าตัวทาง LINE เพื่อกรอกเลขบัตรประชาชน 13 หลักและเบอร์มือถือด้วยตนเอง (ใช้ได้ 1 ครั้ง)
            </p>
            <div className="break-all rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-mono text-slate-800">
              {linkModal.url}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkModal(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
              >
                ปิด
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(linkModal.url);
                  toast('คัดลอกลิงก์เรียบร้อยแล้ว');
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>คัดลอกลิงก์</span>
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
