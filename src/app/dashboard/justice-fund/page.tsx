'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, HandCoins, Pencil, Trash2, ExternalLink } from 'lucide-react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { TRAINING_DEMO_UNIT_CODE } from '@/config/trainingDemoCenter';
import { useDashboardHeader } from '@/context/DashboardHeaderContext';
import { isTrainingEnv } from '@/utils/env';
import { formatCurrency, formatThaiDate } from '@/utils/formatters';
import { FundWizardModal } from '@/components/fund/FundWizardModal';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { useFeedback } from '@/components/ui/ToastProvider';

function getFundStatusStyle(status: string) {
  switch (status) {
    case 'อนุมัติ': return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'รับเรื่องแล้ว': return 'bg-blue-50 text-blue-800 border-blue-200';
    case 'ให้แก้ไข': return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'ไม่อนุมัติ': return 'bg-red-50 text-red-800 border-red-200';
    default: return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export default function JusticeFundPage() {
  const { profile } = useAuth();
  const { toast, confirm } = useFeedback();

  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Record<string, any> | null>(null);

  const loadRequests = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      let q = supabase.from('mediation_fund_requests').select('*').order('created_at', { ascending: false });
      if (profile.role === 'user') {
        q = isTrainingEnv() && profile.unit_code === TRAINING_DEMO_UNIT_CODE
          ? q.eq('unit_code', TRAINING_DEMO_UNIT_CODE)
          : q.eq('user_id', profile.id);
      } else if (isTrainingEnv()) q = q.neq('unit_code', TRAINING_DEMO_UNIT_CODE);
      const { data, error } = await q;
      if (error) throw error;
      setRows(data || []);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดข้อมูลกองทุนไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, toast]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  useDashboardHeader(
    {
      title: 'คำขอเงินกองทุนยุติธรรม',
      subtitle: 'ยื่นขอรับการสนับสนุนจัดโครงการเผยแพร่ความรู้ทางกฎหมาย พร้อมสร้างเอกสารราชการครบชุด',
      actions: (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://drive.google.com/drive/folders/136VcqODodLvWesd42mG6bYPZCShC_Pde?usp=drive_link"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <span className="hidden sm:inline">ดาวน์โหลดแบบฟอร์ม</span>
          </a>
          <button type="button" onClick={() => { setEditingRow(null); setModalOpen(true); }} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>ยื่นคำขอใหม่</span>
          </button>
        </div>
      ),
    },
    []
  );

  if (!profile) return null;
  const isStaff = profile.role === 'admin' || profile.role === 'subadmin';

  const filtered = rows.filter((r) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      String(r.project_name || '').toLowerCase().includes(q) ||
      String(r.center_name || '').toLowerCase().includes(q) ||
      String(r.status || '').toLowerCase().includes(q)
    );
  });

  const handleSave = async (values: Record<string, any>, isEdit: boolean) => {
    const keys = [
      'user_id', 'unit_code', 'center_name', 'project_name', 'proposer_name',
      'office_address', 'coordinator_name', 'coordinator_phone', 'coordinator_email',
      'aim', 'rationale', 'target_group', 'target_count', 'location',
      'event_date', 'meeting_date', 'budget_request', 'project_file', 'speaker_file',
      'schedule', 'cost_estimation', 'references_info', 'status', 'feedback',
    ];
    const payload: Record<string, any> = { updated_at: new Date().toISOString() };
    for (const k of keys) {
      if (values[k] !== undefined) payload[k] = values[k] === '' ? null : values[k];
    }

    if (isEdit && values.id) {
      const { error } = await supabase.from('mediation_fund_requests').update(payload).eq('id', values.id);
      if (error) { toast(error.message, 'error'); throw error; }
      toast('อัปเดตคำขอรับเงินกองทุนเรียบร้อยแล้ว');
    } else {
      payload.user_id = payload.user_id || profile.id;
      payload.unit_code = payload.unit_code || profile.unit_code;
      payload.status = 'รอดำเนินการ';
      const { error } = await supabase.from('mediation_fund_requests').insert([payload]);
      if (error) { toast(error.message, 'error'); throw error; }
      toast('ยื่นคำขอรับเงินกองทุนเรียบร้อยแล้ว');
    }
    loadRequests();
  };

  const canDeleteRow = (row: Record<string, any>) =>
    isStaff || !row.status || row.status === 'รอดำเนินการ' || row.status === 'ให้แก้ไข';

  const handleDelete = async (row: Record<string, any>) => {
    const ok = await confirm({
      title: 'ยืนยันการลบคำขอ',
      message: `ต้องการลบคำขอ "${row.project_name}" ใช่หรือไม่?`,
      confirmLabel: 'ลบคำขอ',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('mediation_fund_requests').delete().eq('id', row.id);
    if (!error) { toast('ลบคำขอเรียบร้อยแล้ว'); loadRequests(); }
  };

  return (
    <div className="space-y-5">
      <SearchToolbar value={searchTerm} onChange={setSearchTerm} placeholder="ค้นหาชื่อโครงการ ศูนย์ไกล่เกลี่ย หรือสถานะ..." totalCount={filtered.length} unitLabel="คำขอ" />

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดคำขอรับเงินกองทุนยุติธรรม..." />
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-slate-500">
          <HandCoins className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-base font-semibold text-slate-700">ยังไม่มีรายการคำขอรับเงินกองทุนยุติธรรม</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((r) => (
            <article key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${getFundStatusStyle(r.status)}`}>{r.status || 'รอดำเนินการ'}</span>
                    <span className="text-xs font-semibold text-emerald-700">วงเงินที่ขอ: {formatCurrency(r.budget_request)}</span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900">{r.project_name}</h2>
                  {isStaff && r.center_name && <p className="text-xs font-medium text-blue-700">ศูนย์ผู้ยื่น: {r.center_name}</p>}
                  <p className="text-xs text-slate-500">วันที่จัดกิจกรรม: {formatThaiDate(r.event_date, true)} • เป้าหมาย {r.target_count || '-'} คน</p>
                  {r.feedback && <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"><strong>ข้อเสนอแนะ สยจ.:</strong> {r.feedback}</p>}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {r.project_file?.startsWith('http') && (
                    <a href={r.project_file} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700"><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span>ไฟล์โครงการ</span></a>
                  )}
                  <button type="button" onClick={() => { setEditingRow(r); setModalOpen(true); }} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">
                    <Pencil className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                    <span>{isStaff ? 'ตรวจ / แก้ไข' : 'เปิดดู / พิมพ์เอกสาร'}</span>
                  </button>
                  {canDeleteRow(r) && (
                    <button type="button" aria-label="ลบคำขอ" onClick={() => handleDelete(r)} className="inline-flex items-center rounded-xl border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <FundWizardModal open={modalOpen} onClose={() => setModalOpen(false)} profile={profile} editingRow={editingRow} onSave={handleSave} />
    </div>
  );
}
