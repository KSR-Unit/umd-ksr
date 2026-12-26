'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Search, Copy, Building2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/domain';
import { THAI_PROVINCES } from '@/config/provinces';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import {
  StaffCommitteeMembersGrid,
  type StaffCenterLite,
  type StaffCommitteeLite,
} from './StaffCommitteeMembersGrid';

function roleOrder(role?: string | null): number {
  const r = (role || '').trim();
  if (r.includes('รองประธาน')) return 2;
  if (r.includes('ประธาน')) return 1;
  if (r.includes('เหรัญญิก') || r.includes('เลขานุการ')) return 3;
  if (r.includes('ที่ปรึกษา')) return 5;
  return 4;
}

export function StaffCommitteeLinkManager({ profile }: { profile: UserProfile }) {
  const { toast } = useFeedback();
  const isProvincial = profile.role === 'subadmin';
  const [search, setSearch] = useState('');
  const [provinceFilter, setProvinceFilter] = useState(isProvincial ? profile.province || '' : '');
  const [centers, setCenters] = useState<StaffCenterLite[]>([]);
  const [loadingCenters, setLoadingCenters] = useState(true);
  const [selectedCenter, setSelectedCenter] = useState<StaffCenterLite | null>(null);
  const [members, setMembers] = useState<StaffCommitteeLite[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [creatingLinkId, setCreatingLinkId] = useState<string | null>(null);
  const [linkModal, setLinkModal] = useState<{ fullName: string; url: string; expiresText?: string } | null>(null);

  const loadCenters = useCallback(async () => {
    setLoadingCenters(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (!isProvincial && provinceFilter) params.set('province', provinceFilter);
      const res = await fetch(`/api/committee/staff-centers-list?${params.toString()}`, {
        headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'โหลดรายชื่อศูนย์ไม่สำเร็จ');
      setCenters(json.centers || []);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดรายชื่อศูนย์ไม่สำเร็จ', 'error');
    } finally {
      setLoadingCenters(false);
    }
  }, [search, provinceFilter, isProvincial, toast]);

  useEffect(() => {
    const t = setTimeout(() => { loadCenters(); }, 250);
    return () => clearTimeout(t);
  }, [loadCenters]);

  const handleSelectCenter = async (c: StaffCenterLite) => {
    setSelectedCenter(c);
    setLoadingMembers(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch(`/api/committee/staff-centers-list?centerId=${encodeURIComponent(c.id)}`, {
        headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'โหลดรายชื่อคณะทำงานไม่สำเร็จ');
      setMembers(((json.members || []) as StaffCommitteeLite[]).sort((a, b) => roleOrder(a.committee_role) - roleOrder(b.committee_role)));
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดรายชื่อคณะทำงานไม่สำเร็จ', 'error');
    } finally {
      setLoadingMembers(false);
    }
  };

  const handleCreateLink = async (m: StaffCommitteeLite) => {
    setCreatingLinkId(m.id);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/committee/create-verify-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify({ committeeId: m.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'สร้างลิงก์ไม่สำเร็จ');
      const expiresText = json.expiresAt
        ? new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(json.expiresAt))
        : undefined;
      setLinkModal({ fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(), url: `${window.location.origin}${json.path}`, expiresText });
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'สร้างลิงก์ไม่สำเร็จ', 'error');
    } finally {
      setCreatingLinkId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-950">
        <p className="font-bold">ออกลิงก์ยืนยันตัวตนให้คณะทำงานประจำศูนย์ (ขอบเขต: {isProvincial ? profile.province || '-' : 'ทุกจังหวัดรวมกรุงเทพมหานคร'})</p>
        <p className="mt-0.5 text-blue-800">เลือกศูนย์ไกล่เกลี่ยฯ เพื่อตรวจสอบรายชื่อคณะทำงานและสร้างลิงก์ยืนยันตัวตนสำหรับเปิดใช้งานบัญชีส่วนตัว (ระบบลืมรหัสผ่านของคณะทำงานยังคงใช้งานได้ตามปกติ)</p>
      </div>

      {selectedCenter ? (
        <StaffCommitteeMembersGrid
          center={selectedCenter} members={members} loading={loadingMembers}
          creatingLinkId={creatingLinkId} onBack={() => setSelectedCenter(null)} onCreateLink={handleCreateLink}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search" value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อศูนย์ รหัสศูนย์ ตำบล หรืออำเภอ..."
                className="min-h-[44px] w-full rounded-xl border border-slate-300 pr-3.5 pl-10 text-base text-slate-900"
              />
            </div>
            {!isProvincial && (
              <select aria-label="กรองจังหวัด" value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 sm:w-56">
                <option value="">ทุกจังหวัด (รวม กทม.)</option>
                {THAI_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            )}
          </div>

          {loadingCenters ? (
            <RlpdLoadingIndicator message="กำลังโหลดรายชื่อศูนย์ไกล่เกลี่ย..." />
          ) : centers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">ไม่พบศูนย์ที่เปิดดำเนินการตามเงื่อนไข</div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {centers.map((c) => (
                <button key={c.id} type="button" onClick={() => handleSelectCenter(c)} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-blue-400 hover:bg-blue-50/30">
                  <div>
                    <span className="text-xs font-bold text-blue-700">{c.center_code}</span>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">{c.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatThaiArea(c.subdistrict, c.district, c.province, true)}</p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />ดูรายชื่อและออกลิงก์ยืนยันตัวตน &rarr;
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <ModalDialog open={Boolean(linkModal)} onClose={() => setLinkModal(null)} title="ลิงก์ยืนยันข้อมูลและเปิดใช้งานบัญชี" subtitle={linkModal?.fullName} maxWidthClass="max-w-md">
        {linkModal && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              ส่งลิงก์นี้ให้คณะทำงานทาง LINE เพื่อรับทราบประกาศ PDPA และเปิดใช้บัญชีส่วนตัว (ใช้ได้ 1 ครั้ง{linkModal.expiresText ? ` ถึงวันที่ ${linkModal.expiresText} น.` : ''})
            </p>
            <div className="break-all rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800">{linkModal.url}</div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLinkModal(null)} className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">ปิด</button>
              <button type="button" onClick={() => { navigator.clipboard.writeText(linkModal.url); toast('คัดลอกลิงก์เรียบร้อยแล้ว'); }} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700">
                <Copy className="h-4 w-4" aria-hidden="true" /><span>คัดลอกลิงก์</span>
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
