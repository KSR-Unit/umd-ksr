'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Users, Link2, Copy, UserCircle2, Phone, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useDashboardHeader } from '@/context/DashboardHeaderContext';
import { formatCenterFullName } from '@/utils/formatters';
import { toDisplayImageUrl } from '@/utils/imageUrl';
import { StaffCommitteeLinkManager } from '@/components/committee/StaffCommitteeLinkManager';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useFeedback } from '@/components/ui/ToastProvider';

interface CommitteeMember {
  id: string;
  title: string | null;
  first_name: string | null;
  last_name: string | null;
  committee_role: string | null;
  phone: string | null;
  email?: string | null;
  photo_url?: string | null;
  citizen_id: string | null;
  auth_user_id: string | null;
  term_status: string | null;
}

function getRoleTier(role?: string | null): number {
  const r = (role || '').trim();
  if (r.includes('รองประธาน')) return 2;
  if (r.includes('ประธาน')) return 1;
  if (r.includes('เหรัญญิก') || r.includes('เลขานุการ')) return 3;
  if (r.includes('ที่ปรึกษา')) return 5;
  return 4;
}

export default function CenterCommitteePage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  useDashboardHeader(
    profile
      ? {
          title: 'ผังโครงสร้างคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
          subtitle: `${formatCenterFullName(profile)} (${profile.unit_code || '-'})`,
        }
      : {},
    [profile]
  );
  const [members, setMembers] = useState<CommitteeMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingLinkId, setCreatingLinkId] = useState<string | null>(null);
  const [linkModal, setLinkModal] = useState<{ fullName: string; url: string; expiresText?: string } | null>(null);

  const loadMembers = useCallback(async () => {
    if (!profile?.unit_code || profile.role === 'admin' || profile.role === 'subadmin') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      let rawList: CommitteeMember[] = [];
      if (profile.trainingViewMode === 'president' || profile.trainingViewMode === 'member') {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(
          `/api/training/preview-options?action=committees&unitCode=${encodeURIComponent(profile.unit_code)}`,
          { headers: { Authorization: `Bearer ${session?.access_token || ''}` } }
        );
        const json = await res.json();
        rawList = (json.members as CommitteeMember[]) || [];
      } else {
        const { data, error } = await supabase.rpc('get_my_center_committees');
        if (error) throw error;
        rawList = (data as CommitteeMember[]) || [];
      }
      const filtered =
        profile.role === 'user'
          ? rawList.filter(
              (m) =>
                m.term_status !== 'expired' &&
                !String(m.term_status || '').includes('หมดวาระ') &&
                !String(m.committee_role || '').includes('หมดวาระ')
            )
          : rawList;
      setMembers(filtered.sort((a, b) => getRoleTier(a.committee_role) - getRoleTier(b.committee_role)));
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดทำเนียบคณะทำงานไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile?.unit_code, profile?.role, profile?.trainingViewMode, toast]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const handleCreateLink = async (m: CommitteeMember) => {
    setCreatingLinkId(m.id);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/committee/create-verify-link', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({ committeeId: m.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'สร้างลิงก์ไม่สำเร็จ');
      const expiresText = json.expiresAt
        ? new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' }).format(new Date(json.expiresAt))
        : undefined;
      setLinkModal({
        fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(),
        url: `${window.location.origin}${json.path}`,
        expiresText,
      });
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'สร้างลิงก์ไม่สำเร็จ', 'error');
    } finally {
      setCreatingLinkId(null);
    }
  };

  if (!profile) return null;
  if (profile.role === 'admin' || profile.role === 'subadmin') {
    return <StaffCommitteeLinkManager profile={profile} />;
  }

  // เฉพาะประธานคณะทำงาน (หรือบัญชีหลักเดิมของศูนย์) เท่านั้นที่เห็นปุ่มสร้างลิงก์
  const isLoggedInLegacyShared = !String(profile.unit_code || '').startsWith('CM-');
  const myMember = members.find((m) => m.auth_user_id === profile.id);
  const canCreateLinks =
    profile.trainingViewMode === 'member'
      ? false
      : profile.trainingViewMode === 'president'
        ? true
        : !myMember || getRoleTier(myMember.committee_role) === 1;

  const tiers = [1, 2, 3, 4, 5].map((t) => members.filter((m) => getRoleTier(m.committee_role) === t));

  const renderCard = (m: CommitteeMember) => {
    const fullName = `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim() || '-';
    const hasId = Boolean(m.citizen_id && m.citizen_id.replace(/\D/g, '').length === 13);
    const hasPhone = /^0[0-9]{9}$/.test((m.phone || '').replace(/\D/g, ''));
    const isLinkedToLegacyShared = Boolean(m.auth_user_id && isLoggedInLegacyShared && m.auth_user_id === profile.id);
    const needsVerification = !hasId || !hasPhone || !m.auth_user_id || isLinkedToLegacyShared;

    return (
      <div
        key={m.id}
        className="flex w-full max-w-xs flex-col items-center rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm"
      >
        <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 text-slate-400">
          {m.photo_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={toDisplayImageUrl(m.photo_url, 'w240')} alt={fullName} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <UserCircle2 className="h-11 w-11" aria-hidden="true" />
          )}
        </div>
        <p className="mt-3 text-base font-bold text-slate-900">{fullName}</p>
        <p className="mt-0.5 text-xs font-semibold text-blue-700">{m.committee_role || 'คณะทำงาน'}</p>
        <p className="mt-2 inline-flex items-center gap-1 text-sm text-slate-600">
          <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span>{hasPhone ? m.phone : 'ยังไม่ระบุเบอร์โทร'}</span>
        </p>

        {!needsVerification ? (
          <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ยืนยันตัวตนแล้ว
          </span>
        ) : (
          canCreateLinks && (
            <button
              type="button"
              disabled={creatingLinkId === m.id}
              onClick={() => handleCreateLink(m)}
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {creatingLinkId === m.id
                  ? 'กำลังสร้างลิงก์...'
                  : isLinkedToLegacyShared
                    ? 'สร้างบัญชีส่วนตัว (แทนบัญชีกลางเดิม)'
                    : 'สร้างลิงก์ยืนยันข้อมูล'}
              </span>
            </button>
          )
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดทำเนียบคณะทำงาน..." />
      ) : members.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-slate-500">
          <Users className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-base font-semibold text-slate-700">ยังไม่มีรายชื่อคณะทำงานในศูนย์นี้</p>
        </div>
      ) : (
        <div className="space-y-6">
          {tiers[0].length > 0 && (
            <div className="flex flex-wrap justify-center gap-4">{tiers[0].map(renderCard)}</div>
          )}
          {tiers[1].length > 0 && (
            <div className="flex flex-wrap justify-center gap-4">{tiers[1].map(renderCard)}</div>
          )}
          {tiers[2].length > 0 && (
            <div className="flex flex-wrap justify-center gap-4">{tiers[2].map(renderCard)}</div>
          )}
          {tiers[3].length > 0 && (
            <div className="flex flex-wrap justify-center gap-4">{tiers[3].map(renderCard)}</div>
          )}
          {tiers[4].length > 0 && (
            <div className="border-t border-slate-200 pt-5">
              <p className="mb-4 text-center text-xs font-bold tracking-wide text-slate-500">ที่ปรึกษาประจำศูนย์</p>
              <div className="flex flex-wrap justify-center gap-4">{tiers[4].map(renderCard)}</div>
            </div>
          )}
        </div>
      )}

      <ModalDialog
        open={Boolean(linkModal)}
        onClose={() => setLinkModal(null)}
        title="ลิงก์ยืนยันข้อมูลและเปิดใช้งานบัญชี"
        subtitle={linkModal?.fullName}
        maxWidthClass="max-w-md"
      >
        {linkModal && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              คัดลอกลิงก์นี้ส่งให้เจ้าตัวทาง LINE เพื่อรับทราบประกาศ PDPA และกรอกยืนยันเลขบัตรประชาชน 13 หลักกับเบอร์มือถือ (ใช้ได้ 1 ครั้ง{linkModal.expiresText ? ` ถึงวันที่ ${linkModal.expiresText} น.` : ''})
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
