'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { CheckCircle2, AlertCircle, ShieldCheck, LogIn, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

export default function VerifyCommitteePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState<{
    fullName: string;
    role: string;
    phone: string;
    hasId: boolean;
    isPresident?: boolean;
    willCloseLegacyShared?: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [citizenId, setCitizenId] = useState('');
  const [phone, setPhone] = useState('');
  const [pdpaAccepted, setPdpaAccepted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [doneInfo, setDoneInfo] = useState<{
    phone: string;
    citizenId: string;
    initialPassword: string | null;
    closedLegacyShared?: boolean;
  } | null>(null);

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
    if (!pdpaAccepted) {
      setErrorMsg('กรุณากดรับทราบประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA) ด้านล่างก่อนดำเนินการต่อ');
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
          pdpaAccepted: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || 'บันทึกข้อมูลไม่สำเร็จ');
        setConfirmOpen(false);
      } else {
        setDoneInfo({
          phone: json.phone || phone.replace(/\D/g, ''),
          citizenId: json.citizenId || citizenId.replace(/\D/g, ''),
          initialPassword: json.initialPassword || null,
          closedLegacyShared: Boolean(json.closedLegacyShared),
        });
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
        ) : doneInfo ? (
          <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
            <div className="text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
              <p className="mt-2 text-base font-bold">ยืนยันข้อมูลเรียบร้อยแล้ว</p>
              <p className="text-xs text-emerald-800">ท่านสามารถใช้เลขบัตรประชาชน หรือเบอร์โทรศัพท์เพื่อเข้าสู่ระบบได้ทันที</p>
            </div>
            <div className="space-y-1.5 rounded-xl bg-white p-3.5 text-sm">
              <p><strong>เบอร์โทรศัพท์:</strong> <code className="font-bold text-blue-700">{doneInfo.phone}</code></p>
              <p><strong>เลขบัตรประชาชน:</strong> <code className="font-bold text-blue-700">{doneInfo.citizenId}</code></p>
              {doneInfo.initialPassword && (
                <p><strong>รหัสผ่านชั่วคราว:</strong> <code className="rounded bg-amber-50 px-1.5 py-0.5 font-bold text-amber-900">{doneInfo.initialPassword}</code></p>
              )}
            </div>
            {doneInfo.closedLegacyShared && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                <p className="font-bold">ปิดบัญชีกลางเดิมของศูนย์อัตโนมัติเรียบร้อยแล้ว</p>
                <p className="mt-0.5">
                  กรุณาเข้าสู่ระบบด้วยเลขบัตรประชาชนหรือเบอร์โทรศัพท์และรหัสผ่านส่วนตัวด้านบน และสร้างลิงก์ยืนยันตัวตนให้เลขานุการ/คณะทำงานท่านอื่นในเมนู &ldquo;ทำเนียบคณะทำงานฯ&rdquo;
                </p>
              </div>
            )}
            <button
              type="button"
              onClick={async () => {
                await supabase.auth.signOut().catch(() => {});
                router.push('/login');
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white hover:bg-blue-700"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{doneInfo.closedLegacyShared ? 'ออกจากบัญชีเดิมและเข้าสู่ระบบด้วยบัญชีส่วนตัว' : 'ไปหน้าเข้าสู่ระบบ'}</span>
            </button>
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

            {info.willCloseLegacyShared && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                <div>
                  <p className="font-bold">หมายเหตุสำหรับประธานคณะทำงาน</p>
                  <p className="mt-0.5">
                    เมื่อท่านยืนยันตัวตนเพื่อเปิดใช้บัญชีส่วนตัวเรียบร้อยแล้ว ระบบจะ<strong>ปิดบัญชีกลางเดิมของศูนย์โดยอัตโนมัติ</strong> เพื่อความปลอดภัย คณะทำงานท่านอื่น (เช่น เลขานุการ) จะต้องเข้าใช้งานด้วยบัญชีส่วนตัวจากลิงก์ยืนยันตัวตนที่ท่านหรือเจ้าหน้าที่จังหวัดสร้างให้
                  </p>
                </div>
              </div>
            )}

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

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
              <p className="font-bold text-slate-900">ประกาศคุ้มครองข้อมูลส่วนบุคคล (พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562)</p>
              <ul className="list-disc space-y-1 pl-4">
                <li><strong>ข้อมูลที่จัดเก็บ:</strong> เลขประจำตัวประชาชน 13 หลัก และหมายเลขโทรศัพท์มือถือ</li>
                <li><strong>วัตถุประสงค์:</strong> เพื่อยืนยันตัวตนคณะทำงานประจำศูนย์ฯ สร้างบัญชีเข้าใช้งานระบบรายงานผลการดำเนินงาน และใช้ตรวจสอบคุณสมบัติตาม พ.ร.บ. การไกล่เกลี่ยข้อพิพาท พ.ศ. 2562</li>
                <li><strong>การคุ้มครองข้อมูล:</strong> จัดเก็บอย่างปลอดภัยในระบบของกรมคุ้มครองสิทธิและเสรีภาพ และจำกัดสิทธิ์การเข้าถึงเฉพาะเจ้าหน้าที่ผู้รับผิดชอบเท่านั้น</li>
                <li><strong>สิทธิ์ของเจ้าของข้อมูล:</strong> ท่านสามารถตรวจสอบ ขอแก้ไขข้อมูลให้เป็นปัจจุบัน หรือสอบถามเพิ่มเติมได้ที่กลุ่มงานสนับสนุนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</li>
              </ul>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-blue-200 bg-white p-2.5 font-semibold text-slate-900">
                <input
                  type="checkbox"
                  checked={pdpaAccepted}
                  onChange={(e) => setPdpaAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded"
                />
                <span>ข้าพเจ้ารับทราบประกาศข้างต้น และยินยอมให้จัดเก็บและใช้ข้อมูลส่วนบุคคลเพื่อการปฏิบัติงานของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={!pdpaAccepted}
              className="min-h-[44px] w-full rounded-xl bg-blue-600 px-5 py-3 text-base font-bold text-white hover:bg-blue-700 disabled:opacity-50"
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
