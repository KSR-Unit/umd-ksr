'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Plus, MapPin, Phone, Mail, CheckCircle2, AlertTriangle, ExternalLink, ShieldOff, RotateCcw, Lock, Trash2, ImageIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { isSuperAdminProfile } from '@/types/domain';
import { checkCenterReadiness, isPendingCenterStatus, isReadyCenterStatus } from '@/config/centerStandards';
import { formatProvinceLabel } from '@/config/provinces';
import { fetchRegistrySettings, getDefaultRegistrySettings } from '@/services/registrySettingsService';
import type { CenterAssessment, CenterCommittee, CenterOrderRecord, LinkedCenterAccount, MasterCenter, RegistrySettings } from '@/types/staffCenters';
import {
  deleteCenterAssessment,
  fetchMasterCenterDetail,
  saveCenterAssessment,
  saveCommitteeMember,
  saveMasterCenter,
  syncCenterReadinessStatus,
  verifyAllCenterCommittees,
} from '@/services/staffCentersService';
import { CenterFormModal } from '@/components/staff-centers/CenterFormModal';
import { CommitteeFormModal } from '@/components/staff-centers/CommitteeFormModal';
import { CommitteeCsvImportModal } from '@/components/staff-centers/CommitteeCsvImportModal';
import { CommitteeAmendmentModal } from '@/components/staff-centers/CommitteeAmendmentModal';
import { CommitteeExtensionModal } from '@/components/staff-centers/CommitteeExtensionModal';
import { TerminateCenterModal } from '@/components/staff-centers/TerminateCenterModal';
import { CenterCommitteesTab } from '@/components/staff-centers/CenterCommitteesTab';
import { CenterOrdersHistoryCard } from '@/components/staff-centers/CenterOrdersHistoryCard';
import { RegistrationStepperBanner } from '@/components/staff-centers/RegistrationStepperBanner';
import { PostRegOrderActionBar } from '@/components/staff-centers/PostRegOrderActionBar';
import { AssessmentFormModal } from '@/components/staff-centers/AssessmentFormModal';
import { AssessmentAccordionList } from '@/components/staff-centers/AssessmentAccordionList';
import { CenterAccountCard } from '@/components/staff-centers/CenterAccountCard';
import { RegistryAuditLogPanel } from '@/components/staff-centers/RegistryAuditLogPanel';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { deriveOwnerRefCode } from '@/utils/registrarDocFormatters';
import { toDisplayImageUrl } from '@/utils/imageUrl';

type DetailTabKey = 'info' | 'committees' | 'assessments' | 'account' | 'history';

export default function CenterDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { profile } = useAuth();
  const { toast, confirm } = useFeedback();

  const [tab, setTab] = useState<DetailTabKey>('info');
  const [loading, setLoading] = useState(true);
  const [center, setCenter] = useState<MasterCenter | null>(null);
  const [committees, setCommittees] = useState<CenterCommittee[]>([]);
  const [assessments, setAssessments] = useState<CenterAssessment[]>([]);
  const [account, setAccount] = useState<LinkedCenterAccount | null>(null);
  const [orders, setOrders] = useState<CenterOrderRecord[]>([]);
  const [settings, setSettings] = useState<RegistrySettings>(getDefaultRegistrySettings);

  const [editCenterOpen, setEditCenterOpen] = useState(false);
  const [commModalOpen, setCommModalOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [amendModalOpen, setAmendModalOpen] = useState(false);
  const [extendModalOpen, setExtendModalOpen] = useState(false);
  const [terminateModalOpen, setTerminateModalOpen] = useState(false);
  const [editingComm, setEditingComm] = useState<CenterCommittee | null>(null);
  const [assModalOpen, setAssModalOpen] = useState(false);
  const [editingAss, setEditingAss] = useState<CenterAssessment | null>(null);
  const [assDefaultType, setAssDefaultType] = useState<'establishment' | 'annual'>('establishment');

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get('tab') as DetailTabKey | null;
    if (t && ['info', 'committees', 'assessments', 'account', 'history'].includes(t)) {
      setTab(t);
    }
    const act = sp.get('action');
    if (act === 'amend') setAmendModalOpen(true);
    else if (act === 'extend') setExtendModalOpen(true);
    else if (act === 'terminate') setTerminateModalOpen(true);
  }, []);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const [res, cfg] = await Promise.all([fetchMasterCenterDetail(id), fetchRegistrySettings()]);
      setCenter(res.center);
      setCommittees(res.committees);
      setAssessments(res.assessments);
      setAccount(res.account);
      setOrders(res.orders);
      setSettings(cfg);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ไม่พบข้อมูลศูนย์', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => { loadDetail(); }, [loadDetail]);

  const refreshWithAutoStatus = async () => {
    const syncRes = await syncCenterReadinessStatus(id).catch(() => ({ promoted: false, demoted: false }));
    if (syncRes.promoted) {
      toast('ผ่านการตรวจคณะทำงานและผลประเมินตั้งศูนย์ครบแล้ว ระบบส่งศูนย์เข้า "คิวรอออกประกาศและคำสั่ง" อัตโนมัติ');
    } else if (syncRes.demoted) {
      toast('ข้อมูลยังไม่ครบเงื่อนไข ระบบปรับสถานะกลับเป็น "รอตรวจตั้ง"', 'info');
    }
    await loadDetail();
  };

  if (!profile) return null;
  if (loading || !center) return <RlpdLoadingIndicator message="กำลังเปิดแฟ้มข้อมูลศูนย์ไกล่เกลี่ย..." />;

  const terminated =
    (Boolean(center.termination_order_no?.trim()) && !String(center.termination_order_no).trim().startsWith('-')) ||
    center.status === 'ยุติ';
  const isRegistered = !terminated && !isPendingCenterStatus(center.status) && !isReadyCenterStatus(center.status);
  const canEditCenterInfo = (!isRegistered && !terminated) || isSuperAdminProfile(profile);
  const readiness = checkCenterReadiness(center, committees, settings.committee_quota, assessments, settings.pass_threshold);
  const activeComms = committees.filter((c) => c.term_status !== 'deleted' && c.term_status !== 'expired');
  const step1Verified = Boolean(center.committee_verified_at) || (activeComms.length > 0 && activeComms.every((c) => Boolean(c.is_verified)));
  const step1Complete = readiness.isQualificationReady && step1Verified;
  const hasEstablishmentScore = readiness.hasEstScore;
  const inDraftBatch = Boolean(center.draft_registration_batch_id);
  const hasAnyAssessments = assessments.length > 0;
  const isGroupBDelete =
    Boolean(center.committee_verified_at) ||
    hasAnyAssessments ||
    isReadyCenterStatus(center.status) ||
    Boolean(center.has_score);
  const canDeleteUnregisteredNow =
    !terminated && !isRegistered && !inDraftBatch && !hasAnyAssessments && (!isGroupBDelete || activeComms.length === 0);
  const signedDateText = [center.order_date_day, center.order_date_month, center.order_date_year].filter(Boolean).join('/');

  const handleVerifyAllCommittees = async () => {
    try {
      await verifyAllCenterCommittees(center.id, committees);
      toast('ยืนยันตรวจคุณสมบัติคณะทำงานผ่านทั้งชุดแล้ว ลำดับถัดไปสามารถบันทึกผลประเมินตั้งศูนย์ได้');
      await refreshWithAutoStatus();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ยืนยันผลตรวจคณะทำงานไม่สำเร็จ', 'error');
    }
  };

  const handleCancelStagedAmendment = async () => {
    const ok = await confirm({
      title: 'นำคำขอแก้ไขคณะทำงานออกจากคิว',
      message: `ต้องการยกเลิกคำขอรอคำสั่งแก้ไขของ ${center.name} (${center.center_code}) ออกจากคิวใช่หรือไม่?`,
      confirmLabel: 'นำออกจากคิว',
    });
    if (!ok) return;
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch('/api/staff-centers/batch-amendment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
      body: JSON.stringify({ action: 'unstage', centerId: center.id }),
    });
    if (!res.ok) {
      toast('นำออกจากคิวไม่สำเร็จ', 'error');
      return;
    }
    toast('นำคำขอออกจากคิวรอคำสั่งแก้ไขเรียบร้อยแล้ว');
    await loadDetail();
  };

  const handleCancelStagedQueue = async (kind: 'extension' | 'termination') => {
    const label = kind === 'extension' ? 'ต่อวาระคณะทำงาน' : 'ยุบ / ยกเลิกศูนย์';
    const ok = await confirm({
      title: `นำศูนย์ออกจากคิวรอคำสั่ง${label}`,
      message: `ต้องการนำ ${center.name} (${center.center_code}) ออกจากคิวรอคำสั่ง${label}ใช่หรือไม่?`,
      confirmLabel: 'นำออกจากคิว',
    });
    if (!ok) return;
    const { data: sess } = await supabase.auth.getSession();
    const endpoint = kind === 'extension' ? '/api/staff-centers/batch-extension' : '/api/staff-centers/batch-termination';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
      body: JSON.stringify({ action: 'unstage', centerId: center.id }),
    });
    if (!res.ok) {
      toast('นำออกจากคิวไม่สำเร็จ', 'error');
      return;
    }
    toast(`นำศูนย์ออกจากคิวรอคำสั่ง${label}เรียบร้อยแล้ว`);
    await loadDetail();
  };

  const handleClearAllCommittees = async () => {
    if (hasAnyAssessments) {
      toast('ต้องลบผลคะแนนประเมินตั้งศูนย์ออกก่อน จึงจะล้างรายชื่อคณะทำงานได้', 'error');
      setTab('assessments');
      return;
    }
    const ok1 = await confirm({
      title: 'ยืนยันขั้นที่ 1: ล้างรายชื่อคณะทำงานทั้งชุด',
      message: `ต้องการลบรายชื่อคณะทำงานทั้งหมด ${activeComms.length.toLocaleString('th-TH')} คน ของคำร้อง ${center.center_code} ใช่หรือไม่?`,
      confirmLabel: 'ไปยืนยันขั้นที่ 2',
    });
    if (!ok1) return;
    const ok2 = await confirm({
      title: 'ยืนยันขั้นที่ 2: ลบรายชื่อคณะทำงานถาวร',
      message: `รายชื่อคณะทำงานทั้ง ${activeComms.length.toLocaleString('th-TH')} คนจะถูกลบออกถาวร และสถานะการตรวจคณะทำงานจะถูกรีเซ็ต เพื่อเตรียมลบคำร้องตั้งศูนย์ ยืนยันดำเนินการต่อหรือไม่?`,
      confirmLabel: 'ยืนยันล้างคณะทำงานทั้งหมด',
    });
    if (!ok2) return;

    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch('/api/staff-centers/delete-center', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
      body: JSON.stringify({ action: 'clear_committees', centerId: center.id }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || 'ล้างรายชื่อคณะทำงานไม่สำเร็จ', 'error');
      return;
    }
    toast(json.summary || 'ล้างรายชื่อคณะทำงานทั้งชุดเรียบร้อยแล้ว');
    await loadDetail();
  };

  const handleDeleteUnregisteredCenter = async () => {
    if (!canDeleteUnregisteredNow) {
      if (inDraftBatch) {
        toast('ศูนย์นี้อยู่ในชุดเสนอลงนามแล้ว กรุณานำออกจากชุดในเมนู "ขอตั้งศูนย์ใหม่" แท็บ "2. รอออกประกาศ/คำสั่งตั้งศูนย์" ก่อนย้อนขั้น', 'info');
        return;
      }
      if (hasAnyAssessments) {
        toast(`ขั้นตอนย้อนกลับ (1/2): กรุณาลบผลคะแนนประเมินตั้งศูนย์ออกก่อน (${assessments.length} รายการ)`, 'info');
        setTab('assessments');
        return;
      }
      if (isGroupBDelete && activeComms.length > 0) {
        toast(`ขั้นตอนย้อนกลับ (2/2): ศูนย์นี้ผ่านตรวจคณะทำงานแล้ว กรุณาลบหรือกด "ล้างคณะทำงานทั้งชุด" ก่อน (${activeComms.length} คน)`, 'info');
        setTab('committees');
        return;
      }
      return;
    }

    const ok = await confirm({
      title: 'ยืนยันลบคำร้องตั้งศูนย์ถาวร',
      message: `ต้องการลบคำร้อง "${center.name}" (${center.center_code}) พร้อมข้อมูลคณะทำงานและข้อมูลที่เชื่อมโยงทั้งหมดออกจากระบบถาวรใช่หรือไม่?`,
      confirmLabel: 'ลบคำร้องทั้งหมด',
    });
    if (!ok) return;

    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch('/api/staff-centers/delete-center', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
      body: JSON.stringify({ action: 'delete_center', centerId: center.id }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || 'ลบคำร้องตั้งศูนย์ไม่สำเร็จ', 'error');
      return;
    }
    toast(json.summary || 'ลบคำร้องตั้งศูนย์เรียบร้อยแล้ว');
    router.push('/staff-centers/establishment');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <Link href={!terminated && !isRegistered ? '/staff-centers/establishment' : '/staff-centers'} className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{!terminated && !isRegistered ? 'กลับหน้าขอตั้งศูนย์ใหม่' : 'กลับหน้าศูนย์ที่ขึ้นทะเบียนแล้ว'}</span>
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{center.name}</h1>
            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${terminated ? 'border-rose-200 bg-rose-50 text-rose-700' : isReadyCenterStatus(center.status) ? 'border-indigo-200 bg-indigo-50 text-indigo-800' : isPendingCenterStatus(center.status) ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
              {terminated ? 'ยุติศูนย์แล้ว' : isReadyCenterStatus(center.status) ? 'รอกรอกประกาศ/คำสั่ง' : center.status || 'ขึ้นทะเบียนแล้ว'}
            </span>
            {center.has_pending_amendment && !terminated && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900">รอคำสั่งแก้ไขคณะทำงาน</span>
            )}
            {center.has_pending_extension && !terminated && (
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-900">รอคำสั่งต่อวาระ</span>
            )}
            {center.has_pending_termination && !terminated && (
              <span className="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-900">รอคำสั่งยุบเลิก</span>
            )}
            {orders.filter((o) => o.order_type === 'extension').length > 0 && (
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                ต่อวาระแล้ว {orders.filter((o) => o.order_type === 'extension').length.toLocaleString('th-TH')} รอบ
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600">{center.center_code} • {deriveOwnerRefCode(center.center_code, center.owner_ref_code)} • {formatProvinceLabel(center.province)}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditCenterInfo ? (
            <button type="button" onClick={() => setEditCenterOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50">
              <Pencil className="h-4 w-4 text-blue-600" aria-hidden="true" /><span>แก้ไขข้อมูลศูนย์</span>
            </button>
          ) : (
            <span className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-600">
              <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>ล็อกข้อมูลศูนย์ (แก้ได้เฉพาะผู้ดูแลระบบสูงสุด)</span>
            </span>
          )}
          {!terminated && !isRegistered ? (
            <button
              type="button"
              onClick={handleDeleteUnregisteredCenter}
              title={canDeleteUnregisteredNow ? 'ลบคำร้องตั้งศูนย์ถาวร' : 'ย้อนขั้นเพื่อลบคำร้อง (กดเพื่อดูขั้นตอนที่ต้องลบก่อน)'}
              aria-label={canDeleteUnregisteredNow ? 'ลบคำร้องตั้งศูนย์ถาวร' : 'ย้อนขั้นเพื่อลบคำร้อง'}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                canDeleteUnregisteredNow
                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : !terminated && isRegistered ? (
            <button type="button" onClick={() => setTerminateModalOpen(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-100">
              <ShieldOff className="h-4 w-4" aria-hidden="true" /><span>ยุบ / ยกเลิกศูนย์</span>
            </button>
          ) : terminated && isSuperAdminProfile(profile) ? (
            <button
              type="button"
              onClick={async () => {
                const ok = await confirm({
                  title: 'ยกเลิกคำสั่งยุติและเปิดดำเนินการศูนย์อีกครั้ง',
                  message: `ต้องการเปิดดำเนินการศูนย์ ${center.name} (${center.center_code}) อีกครั้งใช่หรือไม่?`,
                  confirmLabel: 'เปิดดำเนินการอีกครั้ง',
                });
                if (!ok) return;
                const { data: sess } = await supabase.auth.getSession();
                const res = await fetch('/api/staff-centers/terminate-center', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
                  body: JSON.stringify({ action: 'reactivate', centerId: center.id }),
                });
                const json = await res.json();
                if (!res.ok) { toast(json.error || 'เปิดดำเนินการไม่สำเร็จ', 'error'); return; }
                toast('ยกเลิกคำสั่งยุติและเปิดดำเนินการศูนย์เรียบร้อยแล้ว');
                await loadDetail();
              }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" /><span>เปิดดำเนินการอีกครั้ง</span>
            </button>
          ) : null}
        </div>
      </div>

      {!terminated && !isRegistered && (
        <RegistrationStepperBanner
          step1QualificationReady={readiness.isQualificationReady}
          step1Verified={step1Verified}
          hasAddress={readiness.hasAddress}
          withinQuota={readiness.withinQuota}
          activeCount={readiness.activeCount}
          maxQuota={settings.committee_quota}
          hasAll5Roles={readiness.hasAll5Roles}
          missingRoles={readiness.missingRoles}
          hasEstScore={readiness.hasEstScore}
          isEstPassed={readiness.isEstPassed}
          isReadyQueue={isReadyCenterStatus(center.status)}
          onGoCommittees={() => setTab('committees')}
          onOpenEstablishmentEval={() => {
            setEditingAss(null);
            setTab('assessments');
            setAssDefaultType('establishment');
            setAssModalOpen(true);
          }}
        />
      )}

      {!terminated && isRegistered && (
        <div className={`rounded-2xl border p-4 ${readiness.isQualificationReady ? 'border-emerald-200 bg-emerald-50/70' : 'border-amber-200 bg-amber-50/70'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              {readiness.isQualificationReady ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <AlertTriangle className="h-5 w-5 text-amber-600" />}
              <span>การตรวจสอบความถูกต้องขององค์ประกอบศูนย์ (ขึ้นทะเบียนแล้ว)</span>
            </div>
            <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${readiness.isQualificationReady ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              {readiness.isQualificationReady ? 'องค์ประกอบครบถ้วน' : 'กรุณาตรวจสอบองค์ประกอบให้ครบถ้วน'}
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
            <div className="rounded-xl bg-white/80 px-3 py-2"><strong>1. ที่ตั้งศูนย์:</strong> <span className={readiness.hasAddress ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-700'}>{readiness.hasAddress ? 'ครบถ้วน' : 'ยังไม่ครบ'}</span></div>
            <div className="rounded-xl bg-white/80 px-3 py-2"><strong>2. โควตาคณะทำงาน:</strong> <span className={readiness.withinQuota ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-700'}>{readiness.activeCount.toLocaleString('th-TH')} / {settings.committee_quota.toLocaleString('th-TH')} คน (ไม่นับที่ปรึกษา)</span></div>
            <div className="rounded-xl bg-white/80 px-3 py-2"><strong>3. องค์ประกอบ 5 ตำแหน่ง:</strong> <span className={readiness.hasAll5Roles ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-700'}>{readiness.hasAll5Roles ? 'ครบทั้ง 5 ตำแหน่ง' : `ยังขาด ${readiness.missingRoles.join(', ')}`}</span></div>
          </div>
        </div>
      )}

      {!terminated && isRegistered && (
        <PostRegOrderActionBar
          center={center}
          onOpenAmend={() => setAmendModalOpen(true)}
          onOpenExtend={() => setExtendModalOpen(true)}
          onOpenTerminate={() => setTerminateModalOpen(true)}
          onCancelAmend={handleCancelStagedAmendment}
          onCancelExtend={() => handleCancelStagedQueue('extension')}
          onCancelTerminate={() => handleCancelStagedQueue('termination')}
        />
      )}

      <div role="tablist" aria-label="หมวดแฟ้มข้อมูลศูนย์" className="tablist-scroller border-b border-slate-200">
        <button type="button" role="tab" aria-selected={tab === 'info'} onClick={() => setTab('info')} className={`border-b-2 px-4 py-2.5 text-sm font-bold ${tab === 'info' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>ข้อมูลทะเบียน & คำสั่ง</button>
        <button type="button" role="tab" aria-selected={tab === 'committees'} onClick={() => setTab('committees')} className={`border-b-2 px-4 py-2.5 text-sm font-bold ${tab === 'committees' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>คณะทำงาน ({committees.length.toLocaleString('th-TH')})</button>
        <button type="button" role="tab" aria-selected={tab === 'assessments'} onClick={() => setTab('assessments')} className={`border-b-2 px-4 py-2.5 text-sm font-bold ${tab === 'assessments' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>ผลประเมิน ({assessments.length.toLocaleString('th-TH')})</button>
        <button type="button" role="tab" aria-selected={tab === 'account'} onClick={() => setTab('account')} className={`border-b-2 px-4 py-2.5 text-sm font-bold ${tab === 'account' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>บัญชีล็อกอิน</button>
        <button type="button" role="tab" aria-selected={tab === 'history'} onClick={() => setTab('history')} className={`border-b-2 px-4 py-2.5 text-sm font-bold ${tab === 'history' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-600'}`}>ประวัติแก้ไข</button>
      </div>

      {tab === 'info' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
            <div><span className="text-xs text-slate-500">ประเภท / ลักษณะสถานที่ตั้ง</span><p className="font-semibold text-slate-900">{[center.venue_type, center.organization_type].filter(Boolean).join(' • ') || center.center_type_current || '-'}</p></div>
            <div><span className="text-xs text-slate-500">ที่ตั้ง</span><p className="flex items-center gap-1 font-semibold text-slate-900"><MapPin className="h-4 w-4 shrink-0 text-slate-400" />{formatThaiArea(center.subdistrict, center.district, center.province)} {center.postcode || ''}</p></div>
            <div><span className="text-xs text-slate-500">เลขประจำของเจ้าของเรื่อง</span><p className="font-semibold text-slate-900">{deriveOwnerRefCode(center.center_code, center.owner_ref_code)}</p></div>
            <div><span className="text-xs text-slate-500">เบอร์โทรติดต่อกลางศูนย์</span><p className="flex items-center gap-1 font-semibold text-slate-900"><Phone className="h-4 w-4 text-slate-400" />{center.phone || '-'}</p></div>
            <div><span className="text-xs text-slate-500">อีเมลกลางศูนย์</span><p className="flex items-center gap-1 font-semibold text-slate-900"><Mail className="h-4 w-4 text-slate-400" />{center.email || '-'}</p></div>
            <div>
              <span className="text-xs text-slate-500">ประกาศขึ้นทะเบียนศูนย์</span>
              <p className="font-semibold text-slate-900">
                {isRegistered && center.order_no && !String(center.order_no).trim().startsWith('-')
                  ? `ประกาศนายทะเบียน ครั้งที่ ${center.order_no}/${center.order_year || '-'}`
                  : 'ยังไม่มีประกาศ/คำสั่ง (รอจัดชุดเสนอลงนาม)'}
                {isRegistered && signedDateText ? ` (ลงวันที่ ${signedDateText})` : ''}
              </p>
              {center.order_pdf_url && (
                <a href={center.order_pdf_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"><ExternalLink className="h-3.5 w-3.5" /><span>เปิดดูไฟล์ประกาศ/คำสั่งจัดตั้ง</span></a>
              )}
            </div>
            <div><span className="text-xs text-slate-500">คำสั่งยุติ/ยกเลิก</span><p className="font-semibold text-rose-700">{terminated ? (center.termination_order_no ? `คำสั่งที่ ${center.termination_order_no}/${center.termination_order_year || '-'} (${center.termination_date || '-'})` : 'ยุติการดำเนินการ') : 'ยังเปิดดำเนินการ'}</p></div>
            {center.photo_url && (
              <div className="sm:col-span-2">
                <span className="text-xs text-slate-500">ภาพถ่ายสถานที่ตั้งศูนย์ / ป้ายศูนย์</span>
                <div className="mt-2 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center">
                  <img
                    src={toDisplayImageUrl(center.photo_url)}
                    alt={`ภาพถ่าย ${center.name}`}
                    loading="lazy"
                    className="h-28 w-44 rounded-lg border border-slate-200 object-cover"
                  />
                  <div className="space-y-1 text-xs text-slate-600">
                    <p className="flex items-center gap-1 font-bold text-slate-800"><ImageIcon className="h-3.5 w-3.5 text-blue-600" />ภาพถ่ายสถานที่ตั้งศูนย์</p>
                    <a href={center.photo_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline">
                      <ExternalLink className="h-3.5 w-3.5" /><span>เปิดดูภาพขนาดเต็ม</span>
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
          <CenterOrdersHistoryCard orders={orders} />
        </div>
      )}

      {tab === 'committees' && (
        <CenterCommitteesTab
          center={center}
          committees={committees}
          isTerminated={terminated}
          isRegistered={isRegistered}
          qualificationReady={readiness.isQualificationReady}
          committeeVerified={step1Verified}
          hasAssessments={hasAnyAssessments}
          onAdd={() => { setEditingComm(null); setCommModalOpen(true); }}
          onImportCsv={() => setCsvImportOpen(true)}
          onVerifyAll={handleVerifyAllCommittees}
          onClearAllCommittees={handleClearAllCommittees}
          onAmendOrder={() => setAmendModalOpen(true)}
          onCancelStagedAmendment={handleCancelStagedAmendment}
          onExtendTerm={() => setExtendModalOpen(true)}
          onInspect={(cm) => { setEditingComm(cm); setCommModalOpen(true); }}
        />
      )}

      {tab === 'assessments' && (() => {
        const canAnnual = !terminated && isRegistered;
        const canEst = !terminated && !isRegistered && !hasEstablishmentScore;
        return (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                {terminated
                  ? 'ศูนย์นี้ยุติการดำเนินการแล้ว ไม่สามารถบันทึกผลประเมินเพิ่มเติมได้'
                  : isRegistered
                    ? 'ศูนย์ขึ้นทะเบียนแล้ว สามารถบันทึกผลประเมินมาตรฐานประจำปีได้'
                    : hasEstablishmentScore
                      ? 'บันทึกผลประเมินตั้งศูนย์แล้ว (ประเมินตั้งศูนย์ทำได้ครั้งเดียวก่อนขึ้นทะเบียน)'
                      : step1Complete
                        ? 'ตรวจคณะทำงานผ่านแล้ว สามารถบันทึกผลประเมินเพื่อตั้งศูนย์ได้'
                        : 'กรุณาตรวจสอบคณะทำงาน (ขั้นที่ 1) ให้ผ่านก่อน จึงจะเปิดบันทึกผลประเมินเพื่อตั้งศูนย์ได้'}
              </p>
              {canAnnual && (
                <button
                  type="button"
                  onClick={() => { setEditingAss(null); setAssDefaultType('annual'); setAssModalOpen(true); }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" /><span>ประเมินประจำปี</span>
                </button>
              )}
              {canEst && (
                <button
                  type="button"
                  onClick={() => {
                    if (!step1Complete) {
                      toast('กรุณาตรวจรับรองคณะทำงานในแท็บคณะทำงานให้ผ่านก่อน จึงจะประเมินตั้งศูนย์ได้', 'info');
                      setTab('committees');
                      return;
                    }
                    setEditingAss(null);
                    setAssDefaultType('establishment');
                    setAssModalOpen(true);
                  }}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white ${step1Complete ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-slate-400 hover:bg-slate-500'}`}
                >
                  <Plus className="h-4 w-4" /><span>ประเมินเพื่อตั้งศูนย์ (ขั้นที่ 2)</span>
                </button>
              )}
            </div>
            <AssessmentAccordionList
              assessments={assessments}
              isSuperAdmin={isSuperAdminProfile(profile)}
              isCenterRegistered={isRegistered}
              onEdit={(a) => {
                setEditingAss(a);
                setAssDefaultType(a.assessment_type);
                setAssModalOpen(true);
              }}
              onDelete={async (a) => {
                const ok = await confirm({
                  title: 'ยืนยันการลบผลการประเมิน',
                  message: `ต้องการลบผล${a.assessment_type === 'establishment' ? 'ตรวจตั้ง' : 'ประเมินประจำปี'} (ปี ${a.fiscal_year || '-'} • ${a.grade_tier || '-'}) ใช่หรือไม่?`,
                  confirmLabel: 'ลบผลประเมิน',
                });
                if (!ok) return;
                await deleteCenterAssessment(a.id);
                toast('ลบผลการประเมินเรียบร้อยแล้ว');
                await refreshWithAutoStatus();
              }}
            />
          </div>
        );
      })()}

      {tab === 'account' && (
        <CenterAccountCard
          center={center}
          account={account}
          committees={committees}
          isTerminated={terminated}
          isSuperAdmin={isSuperAdminProfile(profile)}
          onUpdated={loadDetail}
        />
      )}
      {tab === 'history' && <RegistryAuditLogPanel centerId={center.id} />}

      <CenterFormModal open={editCenterOpen} onClose={() => setEditCenterOpen(false)} editing={center} userId={profile.id} isSuperAdmin={isSuperAdminProfile(profile)} onSave={async (p, cid) => { await saveMasterCenter(p, cid); toast('บันทึกข้อมูลศูนย์เรียบร้อยแล้ว'); await refreshWithAutoStatus(); }} />
      <CommitteeFormModal open={commModalOpen} onClose={() => setCommModalOpen(false)} center={center} editing={editingComm} activeQuotaCount={readiness.activeCount} maxQuota={settings.committee_quota} isAdmin={profile.role === 'admin'} isSuperAdmin={isSuperAdminProfile(profile)} isCenterRegistered={isRegistered} isCenterTerminated={terminated} userId={profile.id} onSave={async (p, cmId) => { await saveCommitteeMember(p, cmId); toast('บันทึกข้อมูลคณะทำงานเรียบร้อยแล้ว'); await refreshWithAutoStatus(); }} onVerify={async (cmId) => { const { error } = await supabase.from('mediation_center_committees').update({ is_verified: true, updated_at: new Date().toISOString() }).eq('id', cmId); if (error) { toast(error.message, 'error'); return; } toast('ยืนยันผ่านการตรวจสอบคณะทำงานเรียบร้อยแล้ว'); await refreshWithAutoStatus(); }} onDelete={async (cmId) => { const { error } = await supabase.from('mediation_center_committees').update({ term_status: 'deleted', updated_at: new Date().toISOString() }).eq('id', cmId); if (error) { toast(error.message, 'error'); return; } toast('ลบรายชื่อคณะทำงานเรียบร้อยแล้ว'); await refreshWithAutoStatus(); }} />
      <CommitteeCsvImportModal open={csvImportOpen} onClose={() => setCsvImportOpen(false)} center={center} activeQuotaCount={readiness.activeCount} maxQuota={settings.committee_quota} onImported={refreshWithAutoStatus} />
      <CommitteeAmendmentModal open={amendModalOpen} onClose={() => setAmendModalOpen(false)} center={center} committees={committees} maxQuota={settings.committee_quota} userId={profile.id} onSaved={refreshWithAutoStatus} />
      <CommitteeExtensionModal open={extendModalOpen} onClose={() => setExtendModalOpen(false)} center={center} committees={committees} maxQuota={settings.committee_quota} userId={profile.id} onSaved={refreshWithAutoStatus} />
      <TerminateCenterModal open={terminateModalOpen} onClose={() => setTerminateModalOpen(false)} center={center} userId={profile.id} onTerminated={loadDetail} />
      <AssessmentFormModal
        open={assModalOpen}
        onClose={() => { setAssModalOpen(false); setEditingAss(null); }}
        center={center}
        defaultType={assDefaultType}
        editing={editingAss}
        existingAssessments={assessments}
        onSave={async (p, assId) => {
          await saveCenterAssessment(p, assId);
          toast(assId ? 'บันทึกการแก้ไขผลประเมินเรียบร้อยแล้ว' : 'บันทึกผลการประเมินเรียบร้อยแล้ว');
          await refreshWithAutoStatus();
        }}
      />
    </div>
  );
}
