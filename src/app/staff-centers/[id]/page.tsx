'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Pencil, Eye, Plus, MapPin, Phone, UserCheck, FileCheck2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { checkCenterReadiness } from '@/config/centerStandards';
import type { CenterAssessment, CenterCommittee, LinkedCenterAccount, MasterCenter } from '@/types/staffCenters';
import {
  fetchMasterCenterDetail,
  saveCenterAssessment,
  saveCommitteeMember,
  saveMasterCenter,
} from '@/services/staffCentersService';
import { CenterFormModal } from '@/components/staff-centers/CenterFormModal';
import { CommitteeFormModal } from '@/components/staff-centers/CommitteeFormModal';
import { AssessmentFormModal } from '@/components/staff-centers/AssessmentFormModal';
import { AssessmentAccordionList } from '@/components/staff-centers/AssessmentAccordionList';
import { CenterAccountCard } from '@/components/staff-centers/CenterAccountCard';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';

export default function CenterDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [tab, setTab] = useState<'info' | 'committees' | 'assessments' | 'account'>('info');
  const [loading, setLoading] = useState(true);
  const [center, setCenter] = useState<MasterCenter | null>(null);
  const [committees, setCommittees] = useState<CenterCommittee[]>([]);
  const [assessments, setAssessments] = useState<CenterAssessment[]>([]);
  const [account, setAccount] = useState<LinkedCenterAccount | null>(null);

  const [editCenterOpen, setEditCenterOpen] = useState(false);
  const [commModalOpen, setCommModalOpen] = useState(false);
  const [editingComm, setEditingComm] = useState<CenterCommittee | null>(null);
  const [assModalOpen, setAssModalOpen] = useState(false);
  const [assDefaultType, setAssDefaultType] = useState<'establishment' | 'annual'>('establishment');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMasterCenterDetail(id);
      setCenter(res.center);
      setCommittees(res.committees);
      setAssessments(res.assessments);
      setAccount(res.account);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ไม่พบข้อมูลศูนย์', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (!profile) return null;
  if (loading || !center) return <RlpdLoadingIndicator message="กำลังเปิดแฟ้มข้อมูลศูนย์ไกล่เกลี่ย..." />;

  const terminated = Boolean(center.termination_order_no?.trim());
  const readiness = checkCenterReadiness(center, committees);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <Link href="/staff-centers" className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>กลับหน้ารวมทะเบียนศูนย์</span>
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{center.name}</h1>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${terminated ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
              {terminated ? 'ยุติศูนย์แล้ว' : center.status || 'ขึ้นทะเบียนแล้ว'}
            </span>
          </div>
          <p className="text-sm text-slate-600">{center.center_code} • จ.{center.province}</p>
        </div>

        <button type="button" onClick={() => setEditCenterOpen(true)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50">
          <Pencil className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <span>แก้ไขข้อมูล / คำสั่ง</span>
        </button>
      </div>

      <div className={`rounded-2xl border p-4 ${readiness.isReady ? 'border-emerald-200 bg-emerald-50/70' : 'border-amber-200 bg-amber-50/70'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            {readiness.isReady ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />
            )}
            <span>การตรวจสอบความถูกต้องของศูนย์ก่อนประเมินมาตรฐาน</span>
          </div>
          <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${readiness.isReady ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
            {readiness.isReady ? 'ข้อมูลครบถ้วน พร้อมตรวจประเมิน' : 'กรุณาตรวจสอบข้อมูลให้ครบถ้วน'}
          </span>
        </div>
        <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
          <div className="rounded-xl bg-white/80 px-3 py-2">
            <strong>1. ที่ตั้งศูนย์:</strong>{' '}
            <span className={readiness.hasAddress ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
              {readiness.hasAddress ? 'ครบถ้วน' : 'ยังไม่ครบ (จังหวัด/อำเภอ/ตำบล)'}
            </span>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-2">
            <strong>2. โควตาคณะทำงาน:</strong>{' '}
            <span className={readiness.withinQuota ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
              {readiness.activeCount} / 15 คน (ไม่นับที่ปรึกษา)
            </span>
          </div>
          <div className="rounded-xl bg-white/80 px-3 py-2">
            <strong>3. องค์ประกอบ 5 ตำแหน่ง:</strong>{' '}
            <span className={readiness.hasAll5Roles ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
              {readiness.hasAll5Roles ? 'ครบทั้ง 5 ตำแหน่ง' : `ยังขาด ${readiness.missingRoles.join(', ')}`}
            </span>
          </div>
        </div>
      </div>

      <div role="tablist" aria-label="หมวดแฟ้มข้อมูลศูนย์" className="tablist-scroller border-b border-slate-200">
        <button type="button" role="tab" aria-selected={tab === 'info'} onClick={() => setTab('info')} className="px-4 py-2.5 text-sm font-bold text-slate-600">ข้อมูลทะเบียน & คำสั่ง</button>
        <button type="button" role="tab" aria-selected={tab === 'committees'} onClick={() => setTab('committees')} className="px-4 py-2.5 text-sm font-bold text-slate-600">คณะทำงาน ({committees.length})</button>
        <button type="button" role="tab" aria-selected={tab === 'assessments'} onClick={() => setTab('assessments')} className="px-4 py-2.5 text-sm font-bold text-slate-600">ผลประเมิน ({assessments.length})</button>
        <button type="button" role="tab" aria-selected={tab === 'account'} onClick={() => setTab('account')} className="px-4 py-2.5 text-sm font-bold text-slate-600">บัญชีล็อกอิน</button>
      </div>

      {tab === 'info' && (
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
          <div><span className="text-xs text-slate-500">ประเภทศูนย์</span><p className="font-semibold text-slate-900">{center.center_type_current || '-'}</p></div>
          <div><span className="text-xs text-slate-500">ที่ตั้ง</span><p className="flex items-center gap-1 font-semibold text-slate-900"><MapPin className="h-4 w-4 text-slate-400" aria-hidden="true" />ต.{center.subdistrict || '-'} อ.{center.district || '-'} จ.{center.province} {center.postcode || ''}</p></div>
          <div><span className="text-xs text-slate-500">เบอร์โทรติดต่อ</span><p className="flex items-center gap-1 font-semibold text-slate-900"><Phone className="h-4 w-4 text-slate-400" aria-hidden="true" />{center.phone || '-'}</p></div>
          <div><span className="text-xs text-slate-500">พิกัดสถานที่</span><p className="font-semibold text-slate-900">{center.raw_lat_long || '-'}</p></div>
          <div><span className="text-xs text-slate-500">คำสั่งตั้งศูนย์</span><p className="font-semibold text-slate-900">{center.order_no ? `คำสั่งที่ ${center.order_no}/${center.order_year || '-'}` : '-'}</p></div>
          <div><span className="text-xs text-slate-500">คำสั่งยุติ/ยกเลิก</span><p className="font-semibold text-rose-700">{center.termination_order_no ? `คำสั่งที่ ${center.termination_order_no}/${center.termination_order_year || '-'} (${center.termination_date || '-'})` : 'ยังเปิดดำเนินการ'}</p></div>
        </div>
      )}

      {tab === 'committees' && (() => {
        const roleOrder: Record<string, number> = {
          'ประธานคณะทำงาน': 1,
          'รองประธานคณะทำงาน': 2,
          'คณะทำงานและเหรัญญิก': 3,
          'คณะทำงานและเลขานุการ': 4,
          'คณะทำงาน': 5,
          'ที่ปรึกษา': 6,
        };
        const sorted = [...committees].sort((a, b) => (roleOrder[a.committee_role] ?? 99) - (roleOrder[b.committee_role] ?? 99));
        const mainMembers = sorted.filter((cm) => cm.committee_role !== 'ที่ปรึกษา');
        const advisors = sorted.filter((cm) => cm.committee_role === 'ที่ปรึกษา');
        const renderCard = (cm: CenterCommittee) => (
          <div key={cm.id} className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="min-w-0 space-y-1">
              <p className="font-bold text-slate-900">{cm.title || ''}{cm.first_name} {cm.last_name}</p>
              <p className="text-xs font-semibold text-blue-700">{cm.committee_role} {cm.term_status === 'expired' ? '(หมดวาระ)' : ''}</p>
              <p className="text-xs text-slate-500">โทร: {cm.phone || '-'} • วุฒิบัตร: {cm.certificate_no || '-'}</p>
            </div>
            <button type="button" onClick={() => { setEditingComm(cm); setCommModalOpen(true); }} aria-label="ดู/ตรวจสอบคณะทำงาน" className="inline-flex items-center gap-1 rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50">
              {(cm as { is_verified?: boolean }).is_verified && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">ผ่าน</span>
              )}
              <Eye className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
        return (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button type="button" onClick={() => { setEditingComm(null); setCommModalOpen(true); }} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white"><Plus className="h-4 w-4" aria-hidden="true" /><span>เพิ่มคณะทำงาน</span></button>
            </div>
            {committees.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500"><UserCheck className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" /><p className="mt-2">ยังไม่มีรายชื่อคณะทำงานในศูนย์นี้</p></div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {mainMembers.map(renderCard)}
                </div>
                {advisors.length > 0 && (
                  <div className="space-y-2.5 border-t border-slate-200 pt-4">
                    <h3 className="text-sm font-bold text-slate-700">ที่ปรึกษา ({advisors.length} คน)</h3>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {advisors.map(renderCard)}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })()}

      {tab === 'assessments' && (() => {
        const hasEstablishmentScore = assessments.some((a) => a.assessment_type === 'establishment');
        const isRegistered = center.status === 'ขึ้นทะเบียนแล้ว' || (center.status !== 'รอตรวจตั้ง' && !terminated);
        const canAnnual = !terminated && (isRegistered || hasEstablishmentScore);
        const btnType: 'establishment' | 'annual' = canAnnual ? 'annual' : 'establishment';
        return (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              {canAnnual
                ? 'ศูนย์ได้รับการขึ้นทะเบียนและมีผลตรวจตั้งแล้ว พร้อมประเมินมาตรฐานประจำปี'
                : 'ต้องมีผลประเมินตรวจตั้งและได้รับการอนุมัติขึ้นทะเบียนแล้ว จึงจะประเมินประจำปีได้'}
            </p>
            <button
              type="button"
              onClick={() => { setAssDefaultType(btnType); setAssModalOpen(true); }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{canAnnual ? 'ประเมินประจำปี (28 ตัวชี้วัด)' : 'ประเมินตรวจตั้ง (8 ตัวชี้วัด)'}</span>
            </button>
          </div>
          <AssessmentAccordionList assessments={assessments} />
        </div>
        );
      })()}

      {tab === 'account' && <CenterAccountCard center={center} account={account} onUpdated={loadDetail} />}

      <CenterFormModal open={editCenterOpen} onClose={() => setEditCenterOpen(false)} editing={center} userId={profile.id} onSave={async (p, cid) => { await saveMasterCenter(p, cid); toast('บันทึกข้อมูลศูนย์เรียบร้อยแล้ว'); loadDetail(); }} />
      <CommitteeFormModal
        open={commModalOpen}
        onClose={() => setCommModalOpen(false)}
        center={center}
        editing={editingComm}
        activeQuotaCount={readiness.activeCount}
        isAdmin={profile.role === 'admin'}
        onSave={async (p, cmId) => { await saveCommitteeMember(p, cmId); toast('บันทึกข้อมูลคณะทำงานเรียบร้อยแล้ว'); loadDetail(); }}
        onVerify={async (cmId) => {
          const { error } = await supabase.from('mediation_center_committees').update({ is_verified: true, updated_at: new Date().toISOString() }).eq('id', cmId);
          if (error) { toast(error.message, 'error'); return; }
          toast('ยืนยันผ่านการตรวจสอบคณะทำงานเรียบร้อยแล้ว');
          loadDetail();
        }}
        onDelete={async (cmId) => {
          const { error } = await supabase.from('mediation_center_committees').update({ term_status: 'deleted', updated_at: new Date().toISOString() }).eq('id', cmId);
          if (error) { toast(error.message, 'error'); return; }
          toast('ลบข้อมูลคณะทำงานเรียบร้อยแล้ว');
          loadDetail();
        }}
      />
      <AssessmentFormModal open={assModalOpen} onClose={() => setAssModalOpen(false)} center={center} defaultType={assDefaultType} onSave={async (p) => { await saveCenterAssessment(p); toast('บันทึกผลการประเมินเรียบร้อยแล้ว'); loadDetail(); }} />
    </div>
  );
}
