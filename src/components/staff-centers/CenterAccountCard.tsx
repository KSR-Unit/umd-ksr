'use client';

import React, { useState } from 'react';
import { KeyRound, Copy, ShieldCheck, ShieldOff, Loader2, RotateCcw, RefreshCw, Link2, CheckCircle2, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { CenterCommittee, LinkedCenterAccount, MasterCenter } from '@/types/staffCenters';
import { useFeedback } from '@/components/ui/ToastProvider';

interface CenterAccountCardProps {
  center: MasterCenter;
  account: LinkedCenterAccount | null;
  committees: CenterCommittee[];
  isTerminated?: boolean;
  isSuperAdmin?: boolean;
  onUpdated: () => void;
}

export function CenterAccountCard({
  center,
  account,
  committees,
  isTerminated = false,
  isSuperAdmin = false,
  onUpdated,
}: CenterAccountCardProps) {
  const { toast, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [creatingLinkId, setCreatingLinkId] = useState<string | null>(null);
  const [verifyLinkInfo, setVerifyLinkInfo] = useState<{ fullName: string; url: string; expiresText: string } | null>(null);
  const [newCreds, setNewCreds] = useState<{ unit_code: string; email: string; initialPassword: string } | null>(null);

  const activeMembers = committees.filter((c) => c.term_status !== 'expired' && c.term_status !== 'deleted');
  const isLegacySheetAccount = Boolean(account?.unit_code && /^U-\d+/i.test(account.unit_code));
  const lockedByTermination = isTerminated && !isSuperAdmin;
  const linkedPersonalCount = activeMembers.filter((m) => Boolean(m.auth_user_id) && m.auth_user_id !== account?.id).length;
  const migratedToPersonal = !isTerminated && account?.status === 'ปิด' && linkedPersonalCount > 0;

  const callProvisionApi = async (body: Record<string, any>) => {
    setBusy(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch('/api/staff-centers/provision-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
      return json;
    } finally {
      setBusy(false);
    }
  };

  const handleCreateVerifyLink = async (cm: CenterCommittee) => {
    setCreatingLinkId(cm.id);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const res = await fetch('/api/committee/create-verify-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionData.session?.access_token || ''}`,
        },
        body: JSON.stringify({ committeeId: cm.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'สร้างลิงก์ไม่สำเร็จ');
      const url = `${window.location.origin}${json.path}`;
      const fullName = `${cm.title || ''}${cm.first_name} ${cm.last_name}`.trim();
      const expiresText = json.expiresAt
        ? new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(json.expiresAt))
        : '';
      setVerifyLinkInfo({ fullName, url, expiresText });
      const msg = `ลิงก์ยืนยันตัวตนและรับรหัสเข้าใช้งานระบบศูนย์ไกล่เกลี่ยฯ (${fullName})\n${url}${expiresText ? `\n(ใช้งานได้ 1 ครั้ง ภายในวันที่ ${expiresText} น.)` : ''}`;
      navigator.clipboard?.writeText(msg).catch(() => {});
      toast('สร้างและคัดลอกลิงก์ยืนยันตัวตนแล้ว');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'สร้างลิงก์ไม่สำเร็จ', 'error');
    } finally {
      setCreatingLinkId(null);
    }
  };

  const handleProvision = async () => {
    try {
      const res = await callProvisionApi({ centerId: center.id, action: 'provision' });
      if (res.account?.initialPassword) setNewCreds(res.account);
      toast('สร้างบัญชีศูนย์ในระบบและผูกกับประธานศูนย์เรียบร้อยแล้ว');
      onUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'สร้างบัญชีไม่สำเร็จ', 'error');
    }
  };

  const handleResetPassword = async () => {
    if (!account) return;
    const ok = await confirm({
      title: 'ออกรหัสผ่านใหม่ให้ศูนย์',
      message: `ต้องการสุ่มรหัสผ่านใหม่สำหรับบัญชี ${account.unit_code} ใช่หรือไม่?`,
      confirmLabel: 'รีเซ็ตรหัสผ่าน',
    });
    if (!ok) return;
    try {
      const res = await callProvisionApi({ centerId: center.id, action: 'reset_password' });
      if (res.account?.initialPassword) setNewCreds(res.account);
      toast('ออกรหัสผ่านใหม่เรียบร้อยแล้ว');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'รีเซ็ตรหัสผ่านไม่สำเร็จ', 'error');
    }
  };

  const handleSyncProfile = async () => {
    try {
      await callProvisionApi({ centerId: center.id, action: 'sync_profile' });
      toast('ซิงค์ข้อมูลที่ตั้งและเบอร์โทรเข้าบัญชีแล้ว');
      onUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ซิงค์ข้อมูลไม่สำเร็จ', 'error');
    }
  };

  const handleToggle = async () => {
    if (!account) return;
    const nextStatus = account.status === 'เปิด' ? 'ปิด' : 'เปิด';
    try {
      await callProvisionApi({ centerId: center.id, action: 'toggle_status', status: nextStatus });
      toast(`ปรับสถานะบัญชีเป็น "${nextStatus}" แล้ว`);
      onUpdated();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {isTerminated && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <div>
            <p className="font-bold">ศูนย์นี้มีคำสั่งยุติการดำเนินการแล้ว — ปิดสิทธิ์การเข้าสู่ระบบถาวร</p>
            <p className="mt-0.5 text-rose-800">
              ข้อมูลรายงานผลงานและสถิติย้อนหลังยังคงอยู่ในระบบครบถ้วน ห้ามเปิดบัญชีศูนย์ที่ยุติแล้วใช้งานซ้ำ (หากต้องการจัดตั้งศูนย์ใหม่ ณ สถานที่เดิม กรุณายื่นคำร้องขอตั้งศูนย์ใหม่)
            </p>
          </div>
        </div>
      )}

      {migratedToPersonal && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <p className="font-bold">เปลี่ยนไปใช้บัญชีคณะทำงานรายบุคคลแล้ว (ปิดบัญชีกลางเดิมอัตโนมัติ)</p>
            <p className="mt-0.5 text-emerald-800">
              มีคณะทำงานที่เปิดใช้บัญชีส่วนตัวแล้ว {linkedPersonalCount.toLocaleString('th-TH')} จาก {activeMembers.length.toLocaleString('th-TH')} คน และศูนย์ยังคงเปิดดำเนินการตามปกติ
            </p>
          </div>
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-base font-bold text-slate-900">1. บัญชีเข้าใช้งานรายบุคคลของคณะทำงาน (ล็อกอินด้วยเลขบัตร 13 หลัก / เบอร์มือถือ)</h3>
          <p className="text-xs text-slate-500">สร้างลิงก์ส่งให้คณะทำงานกดยืนยันเลขบัตรประชาชนและเบอร์มือถือ เพื่อรับรหัสเข้าใช้งานโดยตรงโดยไม่ต้องพึ่งบัญชีจาก Google Sheets</p>
        </div>

        {verifyLinkInfo && (
          <div className="flex flex-col justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="font-bold text-blue-950">ลิงก์ยืนยันตัวตนของ {verifyLinkInfo.fullName}:</p>
              <p className="truncate text-blue-800">{verifyLinkInfo.url}</p>
              {verifyLinkInfo.expiresText && (
                <p className="mt-0.5 text-[11px] font-semibold text-blue-700">หมดอายุ: {verifyLinkInfo.expiresText} น.</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                const msg = `ลิงก์ยืนยันตัวตนและรับรหัสเข้าใช้งานระบบศูนย์ไกล่เกลี่ยฯ (${verifyLinkInfo.fullName})\n${verifyLinkInfo.url}${verifyLinkInfo.expiresText ? `\n(ใช้งานได้ 1 ครั้ง ภายในวันที่ ${verifyLinkInfo.expiresText} น.)` : ''}`;
                navigator.clipboard?.writeText(msg);
                toast('คัดลอกลิงก์แล้ว');
              }}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 font-bold text-white hover:bg-blue-700"
            >
              <Copy className="h-3.5 w-3.5" /><span>คัดลอกลิงก์ส่ง LINE</span>
            </button>
          </div>
        )}

        {activeMembers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-xs text-slate-500">กรุณาเพิ่มรายชื่อคณะทำงานในแท็บ "คณะทำงาน" ก่อนสร้างลิงก์เข้าใช้งาน</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeMembers.map((cm) => (
              <div key={cm.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-bold text-slate-900">{cm.title || ''}{cm.first_name} {cm.last_name}</p>
                  <p className="truncate text-slate-500">{cm.committee_role}</p>
                </div>
                {cm.auth_user_id && cm.auth_user_id !== account?.id ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800"><CheckCircle2 className="h-3.5 w-3.5" />บัญชีส่วนตัวแล้ว</span>
                ) : lockedByTermination ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200 px-2.5 py-1 font-semibold text-slate-600">ปิดสิทธิ์แล้ว</span>
                ) : (
                  <button type="button" disabled={creatingLinkId === cm.id} onClick={() => handleCreateVerifyLink(cm)} className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 font-bold text-blue-700 hover:bg-blue-50">
                    {creatingLinkId === cm.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                    <span>{cm.auth_user_id ? 'ออกลิงก์บัญชีส่วนตัว' : 'ออกลิงก์รับรหัส'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isLegacySheetAccount ? '2. บัญชีศูนย์เดิมจาก Google Sheets (ใช้ชั่วคราวช่วงเปลี่ยนผ่าน)' : '2. บัญชีหลักประจำศูนย์ในระบบรายงานผล'}
            </h3>
            <p className="text-xs text-slate-500">
              {isLegacySheetAccount ? 'คงไว้ชั่วคราวให้ศูนย์เดิมใช้งานต่อเนื่อง ก่อนจะยกเลิกบัญชีจาก Google Sheets ทั้งหมด' : 'สร้างโดยระบบอัตโนมัติโดยใช้รหัสศูนย์จริงและผูกกับประธานศูนย์'}
            </p>
          </div>
          {lockedByTermination ? (
            <span className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
              <Lock className="h-3.5 w-3.5" /><span>ล็อกบัญชีถาวร</span>
            </span>
          ) : !account ? (
            <button type="button" disabled={busy} onClick={handleProvision} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              <span>สร้างบัญชีหลักของศูนย์</span>
            </button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={handleSyncProfile} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"><RefreshCw className="h-3.5 w-3.5 text-blue-600" /><span>ซิงค์ที่ตั้ง</span></button>
              <button type="button" disabled={busy} onClick={handleResetPassword} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"><RotateCcw className="h-3.5 w-3.5" /><span>รีเซ็ตรหัสผ่าน</span></button>
              <button type="button" disabled={busy} onClick={handleToggle} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${account.status === 'เปิด' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
                {account.status === 'เปิด' ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                <span>{account.status === 'เปิด' ? 'ระงับบัญชี' : 'เปิดบัญชี'}</span>
              </button>
            </div>
          )}
        </div>

        {account && (
          <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-3">
            <div><span className="text-xs text-slate-500">รหัสเข้าใช้งาน</span><p className="font-bold text-slate-900">{account.unit_code}</p></div>
            <div><span className="text-xs text-slate-500">รูปแบบบัญชี</span><p className="font-semibold text-slate-800">{isLegacySheetAccount ? 'บัญชีเดิมจาก Google Sheets' : 'บัญชีสร้างจากระบบเว็บ'}</p></div>
            <div><span className="text-xs text-slate-500">สถานะ</span><p className={`font-bold ${account.status === 'เปิด' ? 'text-emerald-700' : 'text-rose-700'}`}>{account.status}</p></div>
          </div>
        )}

        {newCreds && (
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-950 sm:flex-row sm:items-center">
            <div>
              <p className="font-bold">รหัสเข้าใช้งานล่าสุด (ประธานศูนย์สามารถใช้เลขบัตร 13 หลัก หรือเบอร์มือถือคู่กับรหัสผ่านนี้ได้ทันที):</p>
              <p className="mt-1">รหัสศูนย์: <strong>{newCreds.unit_code}</strong> • รหัสผ่าน: <strong>{newCreds.initialPassword}</strong></p>
            </div>
            <button type="button" onClick={() => { navigator.clipboard.writeText(`บัญชีเข้าใช้งานระบบศูนย์ไกล่เกลี่ยฯ (${center.name})\nรหัสศูนย์: ${newCreds.unit_code}\nรหัสผ่าน: ${newCreds.initialPassword}\n(ประธานศูนย์สามารถใช้เลขบัตรประชาชน 13 หลัก หรือเบอร์มือถือ 10 หลัก เป็นชื่อผู้ใช้ได้)`); toast('คัดลอกแล้ว'); }} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 font-bold text-white">
              <Copy className="h-3.5 w-3.5" /><span>คัดลอกส่ง LINE</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
