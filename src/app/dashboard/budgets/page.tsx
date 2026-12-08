'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, ExternalLink, Wallet } from 'lucide-react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { TRAINING_DEMO_UNIT_CODE } from '@/config/trainingDemoCenter';
import { useDashboardHeader } from '@/context/DashboardHeaderContext';
import { isTrainingEnv } from '@/utils/env';
import type { BudgetExpenseItem } from '@/types/domain';
import { formatCurrency, formatThaiDate } from '@/utils/formatters';
import { BudgetFormModal } from '@/components/budgets/BudgetFormModal';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { useFeedback } from '@/components/ui/ToastProvider';

export default function BudgetsPage() {
  const { profile } = useAuth();
  const { toast, confirm } = useFeedback();

  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Record<string, any> | null>(null);

  const loadBudgets = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      let q = supabase
        .from('pmo_center_budgets')
        .select('*, app_user_profiles(name, province)')
        .eq('status', 'Active')
        .order('approval_date', { ascending: false, nullsFirst: false });

      if (profile.role === 'user') {
        q = isTrainingEnv() && profile.unit_code === TRAINING_DEMO_UNIT_CODE
          ? q.eq('unit_code', TRAINING_DEMO_UNIT_CODE)
          : q.eq('user_id', profile.id);
      } else if (isTrainingEnv()) q = q.neq('unit_code', TRAINING_DEMO_UNIT_CODE);
      const { data, error } = await q;
      if (error) throw error;
      setRows(data || []);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดข้อมูลงบประมาณไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, toast]);

  useEffect(() => {
    loadBudgets();
  }, [loadBudgets]);

  useDashboardHeader(
    {
      title: 'งบประมาณโครงการอื่น',
      subtitle: 'ติดตามวงเงินได้รับอนุมัติ เบิกจ่ายจริง และยอดส่งคืนคลัง',
      actions: (
        <button type="button" onClick={() => { setEditingRow(null); setModalOpen(true); }} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>เพิ่มโครงการใหม่</span>
        </button>
      ),
    },
    []
  );

  if (!profile) return null;

  const filtered = rows.filter((r) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      String(r.project_name || '').toLowerCase().includes(q) ||
      String(r.app_user_profiles?.name || '').toLowerCase().includes(q)
    );
  });

  const totalApproved = filtered.reduce((s, r) => s + (Number(r.budget_amount) || 0), 0);
  const totalSpent = filtered.reduce((s, r) => s + (Number(r.actual_spent) || 0), 0);
  const totalRefund = filtered.reduce((s, r) => s + (Number(r.refund_amount) || 0), 0);
  const showOwner = profile.role === 'admin' || profile.role === 'subadmin';

  const handleSave = async (values: Record<string, any>, items: BudgetExpenseItem[], isEdit: boolean) => {
    const payload = {
      user_id: values.user_id || profile.id,
      unit_code: values.unit_code || profile.unit_code,
      project_name: values.project_name,
      approval_date: values.approval_date || null,
      end_date: values.end_date || null,
      budget_amount: Number(values.budget_amount) || 0,
      actual_spent: Number(values.actual_spent) || 0,
      refund_amount: Number(values.refund_amount) || 0,
      workflow_stage: values.workflow_stage || 'ได้รับอนุมัติ/อยู่ระหว่างจัด',
      summary: values.summary || null,
      file_link: values.file_link || null,
      reporter_name: values.reporter_name || null,
      reporter_phone: values.reporter_phone || null,
      status: 'Active',
      updated_at: new Date().toISOString(),
    };

    let budgetId = values.id;
    if (isEdit && budgetId) {
      const { error } = await supabase.from('pmo_center_budgets').update(payload).eq('id', budgetId);
      if (error) { toast(error.message, 'error'); throw error; }
    } else {
      const { data, error } = await supabase.from('pmo_center_budgets').insert([payload]).select('id').single();
      if (error) { toast(error.message, 'error'); throw error; }
      budgetId = data.id;
    }

    if (budgetId) {
      await supabase.from('pmo_center_budget_items').delete().eq('budget_id', budgetId);
      if (items.length > 0) {
        await supabase.from('pmo_center_budget_items').insert(
          items.map((it) => ({
            budget_id: budgetId,
            category: it.category,
            description: it.description || '',
            estimated_amount: Number(it.estimated_amount) || 0,
            actual_amount: Number(it.actual_amount) || 0,
          }))
        );
      }
    }
    toast('บันทึกข้อมูลงบประมาณเรียบร้อยแล้ว');
    loadBudgets();
  };

  const handleDelete = async (row: Record<string, any>) => {
    const ok = await confirm({
      title: 'ยืนยันการลบโครงการ',
      message: `ต้องการลบ "${row.project_name}" ใช่หรือไม่?`,
      confirmLabel: 'ลบโครงการ',
      destructive: true,
    });
    if (!ok) return;
    await supabase.from('pmo_center_budgets').update({ status: 'Deleted', updated_at: new Date().toISOString() }).eq('id', row.id);
    toast('ลบรายการเรียบร้อยแล้ว');
    loadBudgets();
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><span className="text-xs font-bold text-slate-500">วงเงินอนุมัติรวม</span><p className="mt-1 text-xl font-bold text-slate-900">{formatCurrency(totalApproved)}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><span className="text-xs font-bold text-slate-500">เบิกจ่ายจริงรวม</span><p className="mt-1 text-xl font-bold text-emerald-700">{formatCurrency(totalSpent)}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><span className="text-xs font-bold text-slate-500">คืนเงินเหลือจ่ายรวม</span><p className="mt-1 text-xl font-bold text-rose-700">{formatCurrency(totalRefund)}</p></div>
      </div>

      <SearchToolbar value={searchTerm} onChange={setSearchTerm} placeholder="ค้นหาชื่อโครงการ..." totalCount={filtered.length} unitLabel="โครงการ" />

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดข้อมูลการเบิกจ่ายงบประมาณ..." />
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-slate-500"><Wallet className="h-10 w-10 text-slate-400" aria-hidden="true" /><p className="mt-2 text-base font-semibold text-slate-700">ยังไม่มีรายการงบประมาณโครงการ</p></div>
      ) : (
        <div tabIndex={0} role="region" aria-label="ตารางงบประมาณโครงการ" className="table-wrapper rounded-2xl sm:border sm:border-slate-200 sm:bg-white sm:shadow-xs">
          <table>
            <thead className="bg-slate-50 text-left text-xs font-bold text-slate-600">
              <tr>
                <th className="border-b border-slate-200 px-4 py-3.5">โครงการ</th>
                {showOwner && <th className="border-b border-slate-200 px-4 py-3.5">ศูนย์ไกล่เกลี่ย</th>}
                <th className="border-b border-slate-200 px-4 py-3.5">วันอนุมัติ</th>
                <th className="border-b border-slate-200 px-4 py-3.5">วงเงินอนุมัติ</th>
                <th className="border-b border-slate-200 px-4 py-3.5">คืนเงิน</th>
                <th className="border-b border-slate-200 px-4 py-3.5">เอกสาร</th>
                <th className="border-b border-slate-200 px-4 py-3.5 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-800">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <th scope="row" className="px-4 py-3.5 text-left font-bold text-slate-900">{r.project_name}</th>
                  {showOwner && <td data-label="ศูนย์ไกล่เกลี่ย" className="px-4 py-3.5 text-xs text-slate-600">{r.app_user_profiles?.name || r.unit_code}</td>}
                  <td data-label="วันอนุมัติ" className="px-4 py-3.5">{formatThaiDate(r.approval_date)}</td>
                  <td data-label="วงเงินอนุมัติ" className="px-4 py-3.5 font-semibold text-emerald-700">{formatCurrency(r.budget_amount)}</td>
                  <td data-label="คืนเงิน" className="px-4 py-3.5 font-semibold text-rose-700">{formatCurrency(r.refund_amount)}</td>
                  <td data-label="เอกสาร" className="px-4 py-3.5">
                    {r.file_link?.startsWith('http') ? (
                      <a href={r.file_link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"><ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span>เปิดไฟล์</span></a>
                    ) : <span className="text-slate-400">-</span>}
                  </td>
                  <td data-label="จัดการ" className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => { setEditingRow(r); setModalOpen(true); }} className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"><Pencil className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /><span>แก้ไข</span></button>
                      <button type="button" aria-label="ลบโครงการ" onClick={() => handleDelete(r)} className="inline-flex items-center rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <BudgetFormModal open={modalOpen} onClose={() => setModalOpen(false)} profile={profile} editingRow={editingRow} onSave={handleSave} />
    </div>
  );
}
