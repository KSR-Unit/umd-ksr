'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { FileCheck2, ChevronRight } from 'lucide-react';
import { THAI_PROVINCES } from '@/config/provinces';
import { useAuth } from '@/context/AuthContext';
import type { CenterAssessment } from '@/types/staffCenters';
import { fetchAllAssessmentsPage } from '@/services/staffCentersService';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';

const PAGE_SIZE = 20;

export default function StaffAssessmentsPage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [type, setType] = useState<'establishment' | 'annual'>('annual');
  const [rows, setRows] = useState<CenterAssessment[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [province, setProvince] = useState('');
  const [fiscalYear, setFiscalYear] = useState('');
  const [grade, setGrade] = useState('');
  const [loading, setLoading] = useState(true);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAllAssessmentsPage({ page, pageSize: PAGE_SIZE, type, fiscalYear, province, grade, search: searchTerm });
      setRows(res.rows);
      setTotalItems(res.count);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดผลประเมินไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, type, fiscalYear, province, grade, searchTerm, toast]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  if (!profile) return null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ผลการตรวจประเมินมาตรฐานศูนย์</h1>
        <p className="text-sm text-slate-600">ประวัติคะแนนตรวจตั้งศูนย์ครั้งแรกและผลประเมินมาตรฐานประจำปี</p>
      </div>

      <div role="tablist" aria-label="ประเภทการตรวจประเมิน" className="tablist-scroller border-b border-slate-200">
        <button type="button" role="tab" aria-selected={type === 'annual'} onClick={() => { setType('annual'); setPage(1); }} className="px-4 py-2.5 text-sm font-bold text-slate-600">ประเมินมาตรฐานประจำปี</button>
        <button type="button" role="tab" aria-selected={type === 'establishment'} onClick={() => { setType('establishment'); setPage(1); }} className="px-4 py-2.5 text-sm font-bold text-slate-600">ประเมินตรวจตั้งครั้งแรก</button>
      </div>

      <SearchToolbar value={searchTerm} onChange={(v) => { setSearchTerm(v); setPage(1); }} placeholder="ค้นหาชื่อศูนย์ รหัสศูนย์ อำเภอ..." totalCount={totalItems} unitLabel="รายการ" />

      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        <select aria-label="กรองปีงบประมาณ" value={fiscalYear} onChange={(e) => { setFiscalYear(e.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
          <option value="">ทุกปีงบประมาณ</option>
          {['2570', '2569', '2568', '2567', '2566', '2565', '2564', '2563'].map((y) => (
            <option key={y} value={y}>ปีงบประมาณ {y}</option>
          ))}
        </select>
        {profile.role === 'admin' && (
          <select aria-label="กรองจังหวัด" value={province} onChange={(e) => { setProvince(e.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
            <option value="">ทุกจังหวัด</option>
            {THAI_PROVINCES.map((p) => <option key={p} value={p}>จ.{p}</option>)}
          </select>
        )}
        <select aria-label="กรองระดับผลประเมิน" value={grade} onChange={(e) => { setGrade(e.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800">
          <option value="">ทุกระดับผลประเมิน</option>
          <option value="ระดับดีเด่น A">ระดับดีเด่น A</option>
          <option value="ระดับดีมาก B">ระดับดีมาก B</option>
          <option value="ระดับดี C">ระดับดี C</option>
          <option value="ระดับพอใช้ D">ระดับพอใช้ D</option>
          <option value="ระดับต้องพัฒนา E">ระดับต้องพัฒนา E</option>
          <option value="ไม่พร้อมรับการประเมิน">ไม่พร้อมรับการประเมิน</option>
          <option value="ยุติ">ยุติ</option>
        </select>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดผลการตรวจประเมิน..." />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-sm text-slate-500">
          <FileCheck2 className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <p className="mt-2 font-semibold text-slate-700">ไม่พบผลการประเมินตามเงื่อนไข</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {rows.map((a) => (
            <div key={a.id} className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-blue-700">{a.center_code || '-'}</span>
                  <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-800">{a.grade_tier || '-'}</span>
                </div>
                <p className="font-bold text-slate-900">{a.center_name || '-'}</p>
                <p className="text-xs text-slate-500">อ.{a.district || '-'} จ.{a.province || '-'} {a.assessment_result ? `• ${a.assessment_result}` : ''}</p>
              </div>
              {a.center_id && (
                <Link href={`/staff-centers/${a.center_id}`} className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                  <span>แฟ้มศูนย์</span>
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
