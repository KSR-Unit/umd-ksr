'use client';

import React, { useState } from 'react';
import { ShieldCheck, AlertCircle, Loader2, LogOut } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/domain';
import { formatCenterFullName } from '@/utils/formatters';

interface PdpaConsentGateProps {
  profile: UserProfile;
  onAccepted: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

/**
 * หน้าต่างรับทราบประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA) สำหรับผู้ใช้งานฝั่งศูนย์ไกล่เกลี่ยฯ
 * แสดงเฉพาะครั้งแรกที่ยังไม่มีประวัติ pdpa_accepted_at บนฐานข้อมูล
 */
export function PdpaConsentGate({ profile, onAccepted, onSignOut }: PdpaConsentGateProps) {
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (profile.role !== 'user' || profile.pdpa_accepted_at || profile.trainingMemberRole) {
    return null;
  }

  const handleConfirm = async () => {
    if (!checked || saving) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        setErrorMsg('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
        return;
      }
      const res = await fetch('/api/auth/accept-pdpa', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ accepted: true }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'บันทึกการรับทราบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return;
      }
      await onAccepted();
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdpa-gate-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-7">
        <div className="mb-4 flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 id="pdpa-gate-title" className="text-base font-bold text-slate-900 sm:text-lg">
              ประกาศคุ้มครองข้อมูลส่วนบุคคล
            </h2>
            <p className="text-xs text-slate-500">
              พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 • {formatCenterFullName(profile)} ({profile.unit_code})
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700 sm:text-sm">
          <p className="font-semibold text-slate-900">
            กรมคุ้มครองสิทธิและเสรีภาพ กระทรวงยุติธรรม ขอแจ้งรายละเอียดการจัดเก็บ ใช้ และคุ้มครองข้อมูลส่วนบุคคลในระบบรายงานผลการดำเนินงานศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ดังนี้:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>ข้อมูลที่จัดเก็บ:</strong> ข้อมูลผู้รายงาน คณะทำงานบริหารประจำศูนย์ รายชื่อและข้อมูลที่เกี่ยวข้องกับการประชุม กิจกรรม การอบรม ข้อพิพาท และการขอรับสนับสนุนงบประมาณ
            </li>
            <li>
              <strong>วัตถุประสงค์:</strong> เพื่อการรายงานผลการดำเนินงาน ติดตามประเมินมาตรฐานศูนย์ การเบิกจ่ายงบประมาณ และการจัดทำสถิติตามภารกิจของ พ.ร.บ. การไกล่เกลี่ยข้อพิพาท พ.ศ. 2562
            </li>
            <li>
              <strong>การรักษาความมั่นคงปลอดภัย:</strong> ข้อมูลจัดเก็บในฐานข้อมูลกลางที่จำกัดสิทธิ์การเข้าถึงเฉพาะผู้มีอำนาจหน้าที่ตามระดับจังหวัดและส่วนกลางเท่านั้น
            </li>
            <li>
              <strong>หน้าที่ผู้ใช้งาน:</strong> ผู้รายงานมีหน้าที่คุ้มครองข้อมูลส่วนบุคคลของคู่กรณีและประชาชนที่นำเข้าสู่ระบบ ไม่เปิดเผยข้อมูลให้ผู้ไม่เกี่ยวข้อง และเก็บรักษารหัสผ่านเป็นความลับ
            </li>
            <li>
              <strong>สิทธิ์ของเจ้าของข้อมูล:</strong> สามารถตรวจสอบหรือขอแก้ไขข้อมูลให้เป็นปัจจุบันได้ที่กลุ่มงานสนับสนุนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน กองส่งเสริมการระงับข้อพิพาท
            </li>
          </ul>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-3.5 text-sm font-semibold text-slate-900">
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => {
              setChecked(e.target.checked);
              if (errorMsg) setErrorMsg('');
            }}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          <span>
            ข้าพเจ้าได้อ่านและรับทราบประกาศคุ้มครองข้อมูลส่วนบุคคลข้างต้น และตกลงปฏิบัติตามมาตรการคุ้มครองข้อมูลของระบบรายงานผลการดำเนินงาน
          </span>
        </label>

        {errorMsg && (
          <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={onSignOut}
            disabled={saving}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>ออกจากระบบ</span>
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!checked || saving}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
            <span>{saving ? 'กำลังบันทึก...' : 'รับทราบและเข้าใช้งานระบบ'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
