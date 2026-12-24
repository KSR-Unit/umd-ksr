'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { UserCheck, ChevronRight, Download } from 'lucide-react';
import { THAI_PROVINCES, formatProvinceLabel } from '@/config/provinces';
import { useAuth } from '@/context/AuthContext';
import type { CenterCommittee } from '@/types/staffCenters';
import { fetchCommitteesPage, type CommitteeTermStatusFilter } from '@/services/staffCentersService';
import { fetchAllCommitteesForExport } from '@/services/staffCentersExportService';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { downloadCsv } from '@/utils/csvHelper';

const PAGE_SIZE = 20;

export default function StaffCommitteesPage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [rows, setRows] = useState<CenterCommittee[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [province, setProvince] = useState('');
  const [trainedOnly, setTrainedOnly] = useState(false);
  const [termStatus, setTermStatus] = useState<CommitteeTermStatusFilter>('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  const effectiveProvince = profile?.role === 'subadmin' ? profile.province || '' : province;

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchCommitteesPage({
        page,
        pageSize: PAGE_SIZE,
        province: effectiveProvince,
        trainedOnly,
        termStatus,
        search: searchTerm,
      });
      setRows(res.rows);
      setTotalItems(res.count);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดรายชื่อคณะทำงานไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, effectiveProvince, trainedOnly, termStatus, searchTerm, toast]);

  useEffect(() => { loadRows(); }, [loadRows]);

  if (!profile) return null;

  const handleExportCsv = async () => {
    setExporting(true);
    setExportProgress(0);
    try {
      const allRows = await fetchAllCommitteesForExport({
        province: effectiveProvince,
        trainedOnly,
        termStatus,
        search: searchTerm,
        onProgress: setExportProgress,
      });
      downloadCsv(
        `ทำเนียบคณะทำงาน_${new Date().toISOString().slice(0, 10)}.csv`,
        ['คำนำหน้า', 'ชื่อ', 'นามสกุล', 'ตำแหน่ง', 'สถานะวาระ', 'วันครบวาระ', 'คำสั่งต่อวาระ', 'อำเภอ/เขต', 'จังหวัด', 'เบอร์โทรศัพท์', 'รุ่นที่อบรม', 'เลขที่วุฒิบัตร'],
        allRows.map((cm) => [
          cm.title || '',
          cm.first_name,
          cm.last_name,
          cm.committee_role,
          cm.term_status === 'expired' ? 'หมดวาระ' : 'ดำรงตำแหน่ง',
          cm.term_end_date || '',
          cm.extension_order_no ? `${cm.extension_order_no}/${cm.extension_order_year || ''}` : '',
          cm.district || '',
          cm.province || '',
          cm.phone || '',
          cm.training_batch || '',
          cm.certificate_no || '',
        ])
      );
      toast(`ส่งออกรายชื่อครบ ${allRows.length.toLocaleString('th-TH')} รายการเรียบร้อยแล้ว`);
    } catch {
      toast('ส่งออกไฟล์ไม่สำเร็จ', 'error');
    } finally {
      setExporting(false);
      setExportProgress(0);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ทำเนียบคณะทำงานบริหารประจำศูนย์</h1>
          <p className="text-sm text-slate-600">ค้นหาตามชื่อ นามสกุล เลขที่วุฒิบัตร หรืออำเภอ (แสดงผลหน้าละ 20 รายชื่อ)</p>
        </div>
        <Link href="/staff-centers?status=pending_amendment" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100">
          <span>เปิดคิวรอคำสั่งแก้ไขคณะทำงานเป็นชุด</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <SearchToolbar value={searchTerm} onChange={(v) => { setSearchTerm(v); setPage(1); }} placeholder="ค้นหาชื่อ-สกุล เลขวุฒิบัตร อำเภอ..." totalCount={totalItems} unitLabel="รายชื่อ" />

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        {profile.role === 'admin' && (
          <select aria-label="กรองจังหวัด" value={province} onChange={(e) => { setProvince(e.target.value); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
            <option value="">ทุกจังหวัด</option>
            {THAI_PROVINCES.map((p) => <option key={p} value={p}>{formatProvinceLabel(p)}</option>)}
          </select>
        )}
        <select
          aria-label="กรองสถานะวาระ"
          value={termStatus}
          onChange={(e) => { setTermStatus(e.target.value as CommitteeTermStatusFilter); setPage(1); }}
          className="min-h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
        >
          <option value="">ทุกสถานะวาระ</option>
          <option value="active">กำลังดำรงตำแหน่ง</option>
          <option value="expiring_90d">ใกล้ครบวาระภายใน 90 วัน</option>
          <option value="past_due">ครบกำหนดต่อวาระแล้ว</option>
          <option value="expired">หมดวาระ / พ้นตำแหน่ง</option>
        </select>
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
          <input type="checkbox" checked={trainedOnly} onChange={(e) => { setTrainedOnly(e.target.checked); setPage(1); }} className="h-4 w-4 rounded" />
          <span>เฉพาะผู้ผ่านการอบรมแล้ว</span>
        </label>
        <button type="button" disabled={exporting || totalItems === 0} onClick={handleExportCsv} className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <Download className="h-3.5 w-3.5 text-blue-600" />
          <span>{exporting ? `กำลังดึง ${exportProgress.toLocaleString('th-TH')} รายการ...` : 'ส่งออก CSV'}</span>
        </button>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังค้นหารายชื่อคณะทำงาน..." />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-sm text-slate-500">
          <UserCheck className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <p className="mt-2 font-semibold text-slate-700">ไม่พบรายชื่อคณะทำงาน</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {rows.map((cm) => (
            <div key={cm.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="min-w-0 space-y-1">
                <p className="font-bold text-slate-900">{cm.title || ''}{cm.first_name} {cm.last_name}</p>
                <p className="text-xs font-semibold text-blue-700">
                  {cm.committee_role} {cm.term_status === 'expired' ? '(หมดวาระ)' : ''}
                  {cm.extension_order_no ? ` • ต่อวาระ ${cm.extension_order_no}/${cm.extension_order_year || '-'}` : ''}
                </p>
                <p className="text-xs text-slate-500">
                  {cm.province === 'กรุงเทพมหานคร' ? `เขต${cm.district || '-'} กรุงเทพมหานคร` : `อ.${cm.district || '-'} ${formatProvinceLabel(cm.province)}`} • วุฒิบัตร: {cm.certificate_no || '-'}
                  {cm.term_end_date ? ` • ครบวาระ ${new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium' }).format(new Date(`${cm.term_end_date}T00:00:00+07:00`))}` : ''}
                </p>
              </div>
              {cm.center_id && (
                <Link href={`/staff-centers/${cm.center_id}`} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                  <span>ดูศูนย์</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          ))}
        </div>
      )}

      <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(totalItems / PAGE_SIZE))} onChange={setPage} />
    </div>
  );
}
