'use client';

import React from 'react';
import Link from 'next/link';
import { CalendarClock, CheckCircle2, Clock, Download, Eye, FilePenLine, Plus, Trash2, Upload, UserCheck, UserCircle2, XCircle } from 'lucide-react';
import type { CenterCommittee, MasterCenter } from '@/types/staffCenters';
import { downloadCsv } from '@/utils/csvHelper';
import { toDisplayImageUrl } from '@/utils/imageUrl';

interface Props {
  center: MasterCenter;
  committees: CenterCommittee[];
  isTerminated?: boolean;
  isRegistered?: boolean;
  qualificationReady?: boolean;
  committeeVerified?: boolean;
  hasAssessments?: boolean;
  onAdd: () => void;
  onImportCsv: () => void;
  onVerifyAll?: () => void;
  onClearAllCommittees?: () => void;
  onAmendOrder?: () => void;
  onCancelStagedAmendment?: () => void;
  onExtendTerm?: () => void;
  onInspect: (member: CenterCommittee) => void;
}

const ROLE_ORDER: Record<string, number> = {
  'ประธานคณะทำงาน': 1,
  'รองประธานคณะทำงาน': 2,
  'เหรัญญิกและคณะทำงาน': 3,
  'คณะทำงานและเหรัญญิก': 3,
  'เลขานุการและคณะทำงาน': 4,
  'คณะทำงานและเลขานุการ': 4,
  'คณะทำงาน': 5,
  'ที่ปรึกษา': 6,
};

export function CenterCommitteesTab({
  center,
  committees,
  isTerminated = false,
  isRegistered = false,
  qualificationReady = false,
  committeeVerified = false,
  hasAssessments = false,
  onAdd,
  onImportCsv,
  onVerifyAll,
  onClearAllCommittees,
  onAmendOrder,
  onCancelStagedAmendment,
  onExtendTerm,
  onInspect,
}: Props) {
  const sorted = [...committees].sort(
    (a, b) => (ROLE_ORDER[a.committee_role] ?? 99) - (ROLE_ORDER[b.committee_role] ?? 99)
  );
  const mainMembers = sorted.filter((cm) => !cm.committee_role?.includes('ที่ปรึกษา'));
  const advisors = sorted.filter((cm) => cm.committee_role?.includes('ที่ปรึกษา'));
  const activeMembers = committees.filter((cm) => cm.term_status !== 'deleted' && cm.term_status !== 'expired');
  const verifiedCount = activeMembers.filter((cm) => Boolean(cm.is_verified)).length;
  const staged = center.pending_amendment_data;

  const handleExport = () => {
    downloadCsv(
      `คณะทำงาน_${center.center_code}.csv`,
      ['ลำดับ', 'ตำแหน่ง', 'คำนำหน้า', 'ชื่อ', 'นามสกุล', 'เบอร์โทรศัพท์', 'สถานะวาระ', 'ผ่านอบรมผู้ไกล่เกลี่ย', 'เลขวุฒิบัตร', 'ตรวจสอบแล้ว'],
      sorted.map((cm, idx) => [
        idx + 1,
        cm.committee_role,
        cm.title || '',
        cm.first_name,
        cm.last_name,
        cm.phone || '',
        cm.term_status === 'expired' ? 'หมดวาระ' : 'ดำรงตำแหน่ง',
        cm.is_trained_mediator ? 'ใช่' : 'ไม่',
        cm.certificate_no || '',
        cm.is_verified ? 'ผ่าน' : 'รอตรวจ',
      ])
    );
  };

  const renderCard = (cm: CenterCommittee) => (
    <div key={cm.id} className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-50 text-slate-400">
          {cm.photo_url ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={toDisplayImageUrl(cm.photo_url, 'w160')} alt={`${cm.first_name} ${cm.last_name}`} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <UserCircle2 className="h-7 w-7" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <p className="font-bold text-slate-900">{cm.title || ''}{cm.first_name} {cm.last_name}</p>
          <p className="text-xs font-semibold text-blue-700">
            {cm.committee_role} {cm.term_status === 'expired' ? '(หมดวาระ)' : ''}
            {cm.order_no ? ` • ตั้งศูนย์ ${cm.order_no}/${cm.order_year || '-'}` : ''}
            {cm.extension_order_no ? ` • ต่อวาระ ${cm.extension_order_no}/${cm.extension_order_year || '-'}` : ''}
            {cm.amendment_order_no ? ` • แก้ไข ${cm.amendment_order_no}/${cm.amendment_order_year || '-'}` : ''}
          </p>
          <p className="text-xs text-slate-500">
            โทร: {cm.phone || '-'} • วุฒิบัตร: {cm.certificate_no || '-'}
            {cm.term_end_date ? ` • ครบวาระ ${cm.term_end_date}` : ''}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onInspect(cm)}
        aria-label="ดู/ตรวจสอบคณะทำงาน"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-slate-600 hover:bg-slate-50"
      >
        {cm.is_verified ? (
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">ผ่าน</span>
        ) : (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">รอตรวจ</span>
        )}
        <Eye className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      {!isTerminated && !isRegistered && (
        <div className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border p-3.5 text-xs ${committeeVerified && qualificationReady ? 'border-emerald-200 bg-emerald-50/80' : 'border-blue-200 bg-blue-50/70'}`}>
          <div>
            <p className="font-bold text-slate-900">
              ขั้นที่ 1 การตรวจสอบคุณสมบัติคณะทำงาน ({verifiedCount.toLocaleString('th-TH')} / {activeMembers.length.toLocaleString('th-TH')} คน)
            </p>
            <p className="mt-0.5 text-slate-600">
              {committeeVerified && qualificationReady
                ? 'ตรวจสอบคณะทำงานผ่านครบถ้วนแล้ว สามารถไปขั้นที่ 2 (ประเมินเพื่อตั้งศูนย์) ได้ทันที'
                : qualificationReady
                  ? 'องค์ประกอบครบ 5 ตำแหน่งและไม่เกินโควตาแล้ว กดปุ่มยืนยันด้านขวาเพื่อรับรองผลตรวจคณะทำงานทั้งชุด'
                  : 'กรุณาเพิ่มรายชื่อให้ครบ 5 ตำแหน่งหลัก (ไม่เกินโควตา 15 คน) ก่อนกดยืนยันผลตรวจคณะทำงาน'}
            </p>
          </div>
          {onVerifyAll && (
            <button
              type="button"
              disabled={!qualificationReady}
              onClick={onVerifyAll}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{committeeVerified ? 'ตรวจรับรองคณะทำงานผ่านแล้ว' : 'ยืนยันตรวจคณะทำงานผ่านทั้งชุด'}</span>
            </button>
          )}
        </div>
      )}

      {!isTerminated && isRegistered && center.has_pending_amendment && staged && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs">
          <div className="space-y-0.5">
            <p className="inline-flex items-center gap-1.5 font-bold text-amber-950">
              <Clock className="h-4 w-4 text-amber-700" />
              <span>ศูนย์นี้อยู่ในคิวรอออกคำสั่งแก้ไขคณะทำงาน (ไม่ต้องกรอกเลขคำสั่งทีละศูนย์)</span>
            </p>
            <p className="text-amber-900">
              ปรับรายชื่อเดิม {(staged.changes?.length || 0).toLocaleString('th-TH')} คน • แต่งตั้งใหม่ {(staged.new_members?.length || 0).toLocaleString('th-TH')} คน
              {staged.reason ? ` • เหตุผล: ${staged.reason}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onAmendOrder && (
              <button type="button" onClick={onAmendOrder} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-bold text-amber-900 hover:bg-amber-100">
                <span>แก้ไขคำขอในคิว</span>
              </button>
            )}
            {onCancelStagedAmendment && (
              <button type="button" onClick={onCancelStagedAmendment} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-50">
                <XCircle className="h-3.5 w-3.5" /><span>นำออกจากคิว</span>
              </button>
            )}
            <Link href="/staff-centers/amendments" className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-amber-700 px-3 py-1.5 font-bold text-white hover:bg-amber-800">
              <span>ไปคิวออกคำสั่งแก้ไขเป็นชุด</span>
            </Link>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {!isTerminated && isRegistered && committees.length > 0 && onAmendOrder && (
          <button type="button" onClick={onAmendOrder} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
            <FilePenLine className="h-4 w-4" aria-hidden="true" />
            <span>แก้ไขคณะทำงาน (เข้าคิวรอคำสั่ง)</span>
          </button>
        )}
        {!isTerminated && isRegistered && committees.length > 0 && onExtendTerm && (
          <button type="button" onClick={onExtendTerm} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            <span>คำสั่งต่อวาระ</span>
          </button>
        )}
        {committees.length > 0 && (
          <button type="button" onClick={handleExport} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
            <Download className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <span>ส่งออก CSV</span>
          </button>
        )}
        {!isTerminated && (
          <>
            {!isRegistered && (
              <button type="button" onClick={onImportCsv} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>นำเข้าชุด CSV</span>
              </button>
            )}
            <button type="button" onClick={onAdd} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{isRegistered ? 'เพิ่มรายชื่อตกหล่นเดิม' : 'เพิ่มคณะทำงาน'}</span>
            </button>
          </>
        )}
        {!isTerminated && !isRegistered && committees.length > 0 && onClearAllCommittees && (
          <button
            type="button"
            disabled={hasAssessments}
            title={hasAssessments ? 'ต้องลบผลคะแนนประเมินตั้งศูนย์ออกก่อน จึงจะล้างคณะทำงานได้' : 'ล้างรายชื่อคณะทำงานทั้งชุด'}
            aria-label="ล้างรายชื่อคณะทำงานทั้งชุด"
            onClick={onClearAllCommittees}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {committees.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
          <UserCheck className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-2">ยังไม่มีรายชื่อคณะทำงานในศูนย์นี้</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{mainMembers.map(renderCard)}</div>
          {advisors.length > 0 && (
            <div className="space-y-2.5 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-bold text-slate-700">ที่ปรึกษา ({advisors.length.toLocaleString('th-TH')} คน)</h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{advisors.map(renderCard)}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
