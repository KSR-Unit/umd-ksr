'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { History, Search, RefreshCw } from 'lucide-react';
import type { RegistryAuditLog } from '@/types/staffCenters';
import { fetchRegistryAuditLogs } from '@/services/staffCentersService';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';

interface Props {
  centerId?: string;
}

const ACTION_LABELS: Record<string, { label: string; cls: string }> = {
  center_create: { label: 'ตั้งคำขอใหม่', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  center_update: { label: 'แก้ไขข้อมูลศูนย์', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  center_register: { label: 'อนุมัติขึ้นทะเบียน', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  center_status_change: { label: 'เปลี่ยนสถานะ', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  center_terminate: { label: 'ยุติศูนย์', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  committee_add: { label: 'เพิ่มคณะทำงาน', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  committee_update: { label: 'แก้ไขคณะทำงาน', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  committee_verify: { label: 'ยืนยันคณะทำงาน', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  committee_delete: { label: 'ลบคณะทำงาน', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  assessment_create: { label: 'บันทึกผลประเมิน', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  assessment_update: { label: 'แก้ไขผลประเมิน', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  assessment_delete: { label: 'ลบผลประเมิน', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  account_provision: { label: 'สร้างบัญชีศูนย์', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  account_reset_password: { label: 'รีเซ็ตรหัสผ่าน', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
  account_toggle_status: { label: 'เปิด/ระงับบัญชี', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  verify_link_create: { label: 'ออกลิงก์ยืนยันตัวตน', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  settings_update: { label: 'แก้ไขเกณฑ์ตั้งค่า', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
};

const PAGE_SIZE = 20;

function formatThaiDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  }).format(d);
}

export function RegistryAuditLogPanel({ centerId }: Props) {
  const [rows, setRows] = useState<RegistryAuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchRegistryAuditLogs({ page, pageSize: PAGE_SIZE, centerId, action, search });
      setRows(res.rows);
      setTotal(res.count);
    } catch {
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, centerId, action, search]);

  useEffect(() => { loadLogs(); }, [loadLogs]);

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {centerId ? 'ประวัติการแก้ไขและดำเนินการของศูนย์นี้' : 'ประวัติการปฏิบัติงานระบบทะเบียนศูนย์ทั้งหมด'}
          </h2>
          <p className="text-xs text-slate-500">
            บันทึกอัตโนมัติทุกการขึ้นทะเบียน แก้ไขคำสั่ง ยุบศูนย์ ลบคณะทำงาน แก้ไขผลประเมิน และจัดการบัญชี (ทั้งหมด {total.toLocaleString('th-TH')} รายการ)
          </p>
        </div>
        <button
          type="button"
          onClick={loadLogs}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>รีเฟรช</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            placeholder="ค้นหารายละเอียด ชื่อเจ้าหน้าที่ หรือรหัสศูนย์..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="min-h-10 w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          aria-label="กรองประเภทเหตุการณ์"
          value={action}
          onChange={(e) => { setAction(e.target.value); setPage(1); }}
          className="min-h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
        >
          <option value="">ทุกประเภทการดำเนินการ</option>
          {Object.entries(ACTION_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดประวัติการดำเนินการ..." />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
          <History className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-2 font-semibold text-slate-700">ยังไม่มีประวัติการดำเนินการในช่วงนี้</p>
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((log) => {
            const badge = ACTION_LABELS[log.action] || { label: log.action, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
            return (
              <div key={log.id} className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>{badge.label}</span>
                    {!centerId && log.center_code && log.center_id && (
                      <Link href={`/staff-centers/${log.center_id}`} className="text-xs font-bold text-blue-700 hover:underline">
                        {log.center_code}
                      </Link>
                    )}
                    <span className="text-xs text-slate-500">{formatThaiDateTime(log.created_at)}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{log.summary}</p>
                  <p className="text-xs text-slate-500">
                    ผู้ดำเนินการ: <strong className="text-slate-700">{log.actor_name || '-'}</strong>
                    {log.province ? ` • ${log.province}` : ''}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))} onChange={setPage} />
    </div>
  );
}
