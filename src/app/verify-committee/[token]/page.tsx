'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

export default function VerifyCommitteePage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<{ fullName: string; role: string; phone: string; hasId: boolean } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [citizenId, setCitizenId] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch(`/api/committee/verify-token?token=${encodeURIComponent(token || '')}`)
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!ok) setErrorMsg(j.error || 'ลิงก์ไม่ถูกต้องหรือหมดอายุ');
        else {
          setInfo(j);
          setPhone(j.phone || '');
        }
      })
      .catch(() => setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleReview = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanId = citizenId.replace(/\D/g, '');
    const cleanPhone = phone.replace(/\D/g, '');
    if (!isValidThaiCitizenId(cleanId)) {
      setErrorMsg('เลขบัตรประชาชน 13 หลักไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง');
      return;
    }
    if (!/^0[0-9]{9}$/.test(cleanPhone)) {
      setErrorMsg('กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักขึ้นต้นด้วย 0');
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmSubmit = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/committee/verify-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          citizenId: citizenId.replace(/\D/g, ''),
          phone: phone.replace(/\D/g, ''),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'บันทึกข้อมูลไม่สำเร็จ');
        setConfirmOpen(false);
      } else {
        setDone(true);
        setConfirmOpen(false);
      }
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
      setConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2.5 text-blue-700">
          <ShieldCheck className="h-7 w-7 shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-lg font-bold text-slate-900">ยืนยันข้อมูลคณะทำงานฯ</h1>
            <p className="text-xs text-slate-500">ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</p>
          </div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">กำลังตรวจสอบลิงก์...</p>
        ) : done ? (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center text-emerald-900">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
            <p className="text-base font-bold">ยืนยันข้อมูลเรียบร้อยแล้ว</p>
            <p className="text-xs">ข้อมูลของท่านถูกบันทึกและล็อกเรียบร้อยแล้ว สามารถปิดหน้านี้ได้ทันที</p>
          </div>
        ) : !info ? (
          <div className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-5 text-center text-red-900">
            <AlertCircle className="mx-auto h-10 w-10 text-red-600" aria-hidden="true" />
            <p className="text-sm font-bold">{errorMsg || 'ไม่พบลิงก์นี้'}</p>
          </div>
        ) : (
          <form onSubmit={handleReview} className="space-y-4">
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-3.5 text-sm text-slate-800">
              <p className="font-bold text-slate-900">{info.fullName}</p>
              <p className="text-xs text-slate-600">ตำแหน่ง: {info.role}</p>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="vc-cid" className="block text-sm font-semibold text-slate-800">เลขบัตรประชาชน 13 หลัก</label>
              <input
                id="vc-cid"
                type="text"
                inputMode="numeric"
                required
                maxLength={13}
                value={citizenId}
                onChange={(e) => setCitizenId(e.target.value.replace(/\D/g, ''))}
                placeholder="กรอกตัวเลข 13 หลัก"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="vc-tel" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์มือถือ (10 หลัก)</label>
              <input
                id="vc-tel"
                type="tel"
                inputMode="tel"
                required
                maxLength={10}
                pattern="0[0-9]{9}"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="เช่น 0812345678"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
              />
            </div>

            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-blue-600 px-5 py-3 text-base font-bold text-white hover:bg-blue-700"
            >
              ตรวจสอบและส่งข้อมูล
            </button>
          </form>
        )}

        {confirmOpen && info && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-5 shadow-xl">
              <h2 className="text-base font-bold text-slate-900">ยืนยันความถูกต้องของข้อมูล</h2>
              <div className="space-y-1.5 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-800">
                <p><strong>ชื่อ-สกุล:</strong> {info.fullName}</p>
                <p><strong>เลขบัตรประชาชน:</strong> {citizenId}</p>
                <p><strong>เบอร์โทรศัพท์:</strong> {phone}</p>
              </div>
              <p className="text-xs text-amber-700">เมื่อยืนยันแล้ว เลขบัตรประชาชนจะถูกล็อกทันที (หากต้องการแก้ไขภายหลังต้องติดต่อเจ้าหน้าที่)</p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmOpen(false)} className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">แก้ไข</button>
                <button type="button" disabled={submitting} onClick={handleConfirmSubmit} className="min-h-[44px] rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
                  {submitting ? 'กำลังบันทึก...' : 'ยืนยันถูกต้อง'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
