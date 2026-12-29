'use client';

import React, { useState } from 'react';
import { Award, KeyRound, Loader2, ShieldCheck } from 'lucide-react';

export function AssessorLoginCard({
  initialToken,
  onLoggedIn,
}: {
  initialToken: string;
  onLoggedIn: () => void;
}) {
  const [token, setToken] = useState(initialToken);
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token.trim()) {
      setError('กรุณาเปิดผ่านลิงก์เชิญที่ได้รับจากเจ้าหน้าที่ หรือวางรหัสลิงก์เชิญ');
      return;
    }
    if (pin.replace(/\D/g, '').length !== 6) {
      setError('กรุณากรอกรหัสผ่าน 6 หลักให้ครบถ้วน');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/assessor/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim(), pin: pin.replace(/\D/g, '') }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'เข้าสู่ระบบไม่สำเร็จ');
        return;
      }
      onLoggedIn();
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-lg sm:p-8">
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-md">
          <Award className="h-8 w-8" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">ระบบตรวจประเมินองค์กรต้นแบบ</h1>
        <p className="mt-1 text-xs text-slate-600">สำหรับคณะอนุกรรมการตรวจประเมินฯ กรมคุ้มครองสิทธิและเสรีภาพ</p>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {!initialToken && (
          <div className="space-y-1">
            <label htmlFor="as-token" className="block text-xs font-bold text-slate-700">รหัสลิงก์เชิญ</label>
            <input
              id="as-token"
              type="text"
              required
              placeholder="วางรหัสจากลิงก์ที่ได้รับ"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base"
            />
          </div>
        )}

        <div className="space-y-1">
          <label htmlFor="as-pin" className="block text-xs font-bold text-slate-700">รหัสผ่าน 6 หลักประจำรอบการประเมิน</label>
          <input
            id="as-pin"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            placeholder="กรอกตัวเลข 6 หลัก"
            value={pin}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.4em] text-slate-900 focus:border-blue-600 focus:outline-hidden"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          <span>เข้าสู่หน้าตรวจประเมิน</span>
        </button>

        <p className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>ท่านจะเห็นเฉพาะศูนย์ที่ได้รับมอบหมายในรอบปีนี้เท่านั้น</span>
        </p>
      </form>
    </div>
  );
}
