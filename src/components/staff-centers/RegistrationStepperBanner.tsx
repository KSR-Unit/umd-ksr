'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, CircleDot, Clock, ArrowRight } from 'lucide-react';

interface Props {
  step1QualificationReady: boolean;
  step1Verified: boolean;
  hasAddress: boolean;
  withinQuota: boolean;
  activeCount: number;
  maxQuota: number;
  hasAll5Roles: boolean;
  missingRoles: string[];
  hasEstScore: boolean;
  isEstPassed: boolean;
  isReadyQueue: boolean;
  onGoCommittees: () => void;
  onOpenEstablishmentEval: () => void;
}

export function RegistrationStepperBanner({
  step1QualificationReady,
  step1Verified,
  hasAddress,
  withinQuota,
  activeCount,
  maxQuota,
  hasAll5Roles,
  missingRoles,
  hasEstScore,
  isEstPassed,
  isReadyQueue,
  onGoCommittees,
  onOpenEstablishmentEval,
}: Props) {
  const step1Done = step1QualificationReady && step1Verified;
  const step2Done = step1Done && isEstPassed;
  const currentStep = !step1Done ? 1 : !step2Done ? 2 : 3;

  return (
    <div className="space-y-3 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">ขั้นตอนการขึ้นทะเบียนจัดตั้งศูนย์ใหม่ (4 ลำดับชัดเจน)</h2>
          <p className="text-xs text-slate-600">
            ตรวจคณะทำงานให้ผ่านก่อน → ประเมินตั้งศูนย์ → รวบรวมเข้าคิวกรอกเลขประกาศและคำสั่งพร้อมกันทั้งชุด
          </p>
        </div>
        {currentStep === 1 && (
          <button
            type="button"
            onClick={onGoCommittees}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700"
          >
            <span>ไปตรวจคณะทำงาน (ขั้นที่ 1)</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        {currentStep === 2 && (
          <button
            type="button"
            onClick={onOpenEstablishmentEval}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
          >
            <span>บันทึกผลประเมินตั้งศูนย์ (ขั้นที่ 2)</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        {currentStep === 3 && (
          <Link
            href="/staff-centers/establishment?tab=ready"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
          >
            <span>เปิดคิวออกประกาศ & คำสั่งเป็นชุด</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>

      <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <li className={`rounded-xl border p-3 text-xs ${step1Done ? 'border-emerald-200 bg-emerald-50/80' : 'border-blue-400 bg-white ring-2 ring-blue-100'}`}>
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            {step1Done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <CircleDot className="h-4 w-4 text-blue-600" />}
            <span>1. คำร้อง & ตรวจคณะทำงาน</span>
          </div>
          <ul className="mt-1.5 space-y-0.5 text-[11px] text-slate-700">
            <li>• ที่ตั้ง: <strong className={hasAddress ? 'text-emerald-700' : 'text-rose-700'}>{hasAddress ? 'ครบถ้วน' : 'ยังไม่ครบ'}</strong></li>
            <li>• โควตา: <strong className={withinQuota ? 'text-emerald-700' : 'text-rose-700'}>{activeCount.toLocaleString('th-TH')}/{maxQuota.toLocaleString('th-TH')} คน</strong></li>
            <li>• 5 ตำแหน่ง: <strong className={hasAll5Roles ? 'text-emerald-700' : 'text-rose-700'}>{hasAll5Roles ? 'ครบ' : `ขาด ${missingRoles.length} ตำแหน่ง`}</strong></li>
            <li>• ยืนยันตรวจคุณสมบัติ: <strong className={step1Verified ? 'text-emerald-700' : 'text-amber-700'}>{step1Verified ? 'ตรวจผ่านแล้ว' : 'รอกดยืนยันในแท็บคณะทำงาน'}</strong></li>
          </ul>
        </li>

        <li className={`rounded-xl border p-3 text-xs ${step2Done ? 'border-emerald-200 bg-emerald-50/80' : currentStep === 2 ? 'border-indigo-400 bg-white ring-2 ring-indigo-100' : 'border-slate-200 bg-slate-50/80 text-slate-500'}`}>
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            {step2Done ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : currentStep === 2 ? <CircleDot className="h-4 w-4 text-indigo-600" /> : <Clock className="h-4 w-4 text-slate-400" />}
            <span>2. ประเมินเพื่อตั้งศูนย์</span>
          </div>
          <p className="mt-1.5 text-[11px]">
            {!step1Done
              ? 'เปิดให้บันทึกเมื่อตรวจคณะทำงาน (ขั้นที่ 1) ผ่านแล้ว'
              : isEstPassed
                ? 'ประเมินตั้งศูนย์ผ่านเกณฑ์แล้ว'
                : hasEstScore
                  ? 'มีผลประเมินแล้ว แต่คะแนนยังไม่ผ่านเกณฑ์'
                  : 'พร้อมตรวจประเมินตั้งศูนย์ครั้งแรก (8 ตัวชี้วัด)'}
          </p>
        </li>

        <li className={`rounded-xl border p-3 text-xs ${isReadyQueue && step2Done ? 'border-emerald-400 bg-emerald-50/90 ring-2 ring-emerald-100' : 'border-slate-200 bg-slate-50/80 text-slate-500'}`}>
          <div className="flex items-center gap-1.5 font-bold text-slate-900">
            {isReadyQueue && step2Done ? <CircleDot className="h-4 w-4 text-emerald-600" /> : <Clock className="h-4 w-4 text-slate-400" />}
            <span>3. รอกรอกประกาศ & คำสั่ง</span>
          </div>
          <p className="mt-1.5 text-[11px]">
            {isReadyQueue && step2Done
              ? 'อยู่ในคิวรวมชุดแล้ว รอพิมพ์ร่างประกาศ/คำสั่ง และกรอกเลขคำสั่งครั้งเดียวทั้งชุด'
              : 'เมื่อผ่านทั้ง 2 ส่วน ศูนย์จะเข้าคิวรอออกประกาศและคำสั่งอัตโนมัติ'}
          </p>
        </li>

        <li className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <Clock className="h-4 w-4 text-slate-400" />
            <span>4. ขึ้นทะเบียนแล้ว</span>
          </div>
          <p className="mt-1.5 text-[11px]">
            เมื่อบันทึกเลขประกาศและคำสั่ง ระบบนับวาระคณะทำงาน 3 ปี สร้างบัญชีศูนย์ และจบโฟลจัดตั้ง
          </p>
        </li>
      </ol>
    </div>
  );
}
