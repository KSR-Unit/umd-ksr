'use client';

import React from 'react';
import { ChevronLeft, Link2, Phone, ShieldCheck, UserCircle2 } from 'lucide-react';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { toDisplayImageUrl } from '@/utils/imageUrl';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';

export interface StaffCenterLite {
  id: string;
  center_code: string;
  name: string;
  province: string;
  district: string;
  subdistrict: string;
  phone: string | null;
}

export interface StaffCommitteeLite {
  id: string;
  title: string | null;
  first_name: string | null;
  last_name: string | null;
  committee_role: string | null;
  phone: string | null;
  photo_url: string | null;
  hasCitizenId: boolean;
  hasPersonalAccount: boolean;
}

interface Props {
  center: StaffCenterLite;
  members: StaffCommitteeLite[];
  loading: boolean;
  creatingLinkId: string | null;
  onBack: () => void;
  onCreateLink: (m: StaffCommitteeLite) => void;
}

export function StaffCommitteeMembersGrid({
  center,
  members,
  loading,
  creatingLinkId,
  onBack,
  onCreateLink,
}: Props) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline">
            <ChevronLeft className="h-4 w-4" aria-hidden="true" /><span>กลับไปเลือกศูนย์อื่น</span>
          </button>
          <h2 className="mt-1 text-base font-bold text-slate-900">{center.name}</h2>
          <p className="text-xs text-slate-500">{center.center_code} • {formatThaiArea(center.subdistrict, center.district, center.province)}</p>
        </div>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดรายชื่อคณะทำงาน..." />
      ) : members.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
          ไม่พบรายชื่อคณะทำงานที่ดำรงตำแหน่งในศูนย์นี้
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {members.map((m) => {
            const fullName = `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim() || '-';
            return (
              <div key={m.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 text-slate-400">
                    {m.photo_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={toDisplayImageUrl(m.photo_url, 'w160')} alt={fullName} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <UserCircle2 className="h-8 w-8" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{fullName}</p>
                    <p className="text-xs font-semibold text-blue-700">{m.committee_role || 'คณะทำงาน'}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-600"><Phone className="h-3 w-3" />{m.phone || 'ยังไม่ระบุเบอร์'}</p>
                  </div>
                </div>

                {m.hasPersonalAccount && m.hasCitizenId ? (
                  <span className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />เปิดบัญชีส่วนตัวแล้ว
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={creatingLinkId === m.id}
                    onClick={() => onCreateLink(m)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                  >
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                    <span>{creatingLinkId === m.id ? 'กำลังสร้างลิงก์...' : 'สร้างลิงก์ยืนยันข้อมูล'}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
