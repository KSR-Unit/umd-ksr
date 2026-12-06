'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, KeyRound, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { isTrainingEnv } from '@/utils/env';

export default function ForgotPasswordPage() {
  const isTraining = isTrainingEnv();
  const [username, setUsername] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [doneMsg, setDoneMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg('');
    setDoneMsg('');
    setSubmitting(true);

    try {
      const cleanDigits = username.replace(/\D/g, '');
      const isPhone = /^0[0-9]{9}$/.test(cleanDigits);
      const endpoint = isPhone ? '/api/auth/forgot-password' : '/api/auth/reset-password';
      const payload = isPhone
        ? { phone: cleanDigits, citizenId: nationalId, newPassword }
        : { username, chairmanNationalId: nationalId, newPassword };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'ไม่สามารถตั้งรหัสผ่านใหม่ได้');
      } else {
        setDoneMsg(json.message || 'ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว สามารถเข้าสู่ระบบได้ทันที');
      }
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col justify-start bg-slate-50 px-4 pt-8 pb-12 sm:justify-center">
      <div className="mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8">
        <Link
          href="/login"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>กลับหน้าเข้าสู่ระบบ</span>
        </Link>

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <KeyRound className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">ตั้งรหัสผ่านใหม่</h1>
            <p className="text-xs text-slate-600">
              {isTraining ? 'ยืนยันด้วยรหัส PIN ห้องอบรมจากวิทยากร หรือเบอร์โทรศัพท์' : 'ยืนยันด้วยเลขบัตรประชาชนประธานศูนย์ไกล่เกลี่ย'}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="mb-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {doneMsg ? (
          <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
            <p className="text-sm font-semibold text-emerald-900">{doneMsg}</p>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700"
            >
              ไปหน้าเข้าสู่ระบบ
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} method="POST" className="space-y-4">
            <div className="space-y-1">
              <label htmlFor="reset-user" className="block text-sm font-semibold text-slate-800">
                รหัสศูนย์ หรือ อีเมล <span className="text-red-600" aria-hidden="true">*</span>
              </label>
              <input
                id="reset-user"
                name="username"
                type="text"
                required
                autoComplete="username"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="เช่น U-0003 หรืออีเมลศูนย์"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="reset-nid" className="block text-sm font-semibold text-slate-800">
                {isTraining ? 'รหัส PIN ห้องอบรม หรือ เบอร์โทรศัพท์' : 'เลขบัตรประชาชนประธานศูนย์ (13 หลัก)'}{' '}
                <span className="text-red-600" aria-hidden="true">*</span>
              </label>
              <input
                id="reset-nid"
                name="national_id"
                type="text"
                inputMode="numeric"
                required
                maxLength={17}
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder={isTraining ? 'เช่น 2570 หรือเบอร์โทรศัพท์' : 'กรอกตัวเลข 13 หลัก'}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="reset-pass" className="block text-sm font-semibold text-slate-800">
                รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร) <span className="text-red-600" aria-hidden="true">*</span>
              </label>
              <input
                id="reset-pass"
                name="new_password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="กำหนดรหัสผ่านใหม่"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-base text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-base font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>กำลังบันทึก...</span>
                </>
              ) : (
                <span>ยืนยันตั้งรหัสผ่านใหม่</span>
              )}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
