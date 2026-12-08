'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, CalendarRange } from 'lucide-react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { TRAINING_DEMO_UNIT_CODE } from '@/config/trainingDemoCenter';
import { useDashboardHeader } from '@/context/DashboardHeaderContext';
import { isTrainingEnv } from '@/utils/env';
import { PlanFormModal } from '@/components/plans/PlanFormModal';
import { PlanCard } from '@/components/plans/PlanCard';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { useFeedback } from '@/components/ui/ToastProvider';

const PAGE_SIZE = 20;

export default function PlansPage() {
  const { profile } = useAuth();
  const { toast, confirm } = useFeedback();

  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Record<string, any> | null>(null);

  const loadPlans = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      let q = supabase
        .from('pmo_center_plans')
        .select('*, app_user_profiles(name, province)', { count: 'exact' })
        .eq('status', 'Active');

      if (profile.role === 'user') {
        q = isTrainingEnv() && profile.unit_code === TRAINING_DEMO_UNIT_CODE
          ? q.eq('unit_code', TRAINING_DEMO_UNIT_CODE)
          : q.eq('user_id', profile.id);
      } else if (isTrainingEnv()) q = q.neq('unit_code', TRAINING_DEMO_UNIT_CODE);
      const term = searchTerm.trim();
      if (term) q = q.or(`title.ilike.%${term}%,description.ilike.%${term}%,year.ilike.%${term}%`);

      const from = (page - 1) * PAGE_SIZE;
      const { data, count, error } = await q
        .order('year', { ascending: false })
        .order('created_at', { ascending: false })
        .range(from, from + PAGE_SIZE - 1);

      if (error) throw error;
      setRows(data || []);
      setTotalItems(count || 0);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดแผนงานไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, page, searchTerm, toast]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  useDashboardHeader(
    {
      title: 'แผนการดำเนินงานประจำปี',
      subtitle: 'จัดเก็บแผนปฏิบัติการและติดตามความคืบหน้ากิจกรรมย่อยของศูนย์',
      actions: (
        <button
          type="button"
          onClick={() => { setEditingRow(null); setModalOpen(true); }}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>สร้างแผนดำเนินงาน</span>
        </button>
      ),
    },
    []
  );

  if (!profile) return null;
  const showOwner = profile.role === 'admin' || profile.role === 'subadmin';

  const handleSave = async (values: Record<string, any>, isEdit: boolean) => {
    const payload = {
      user_id: values.user_id || profile.id,
      unit_code: values.unit_code || profile.unit_code,
      year: values.year,
      title: values.title,
      description: values.description || null,
      activities: Array.isArray(values.activities) ? values.activities : [],
      file_link: values.file_link || null,
      reporter_name: values.reporter_name || null,
      reporter_phone: values.reporter_phone || null,
      status: 'Active',
      updated_at: new Date().toISOString(),
    };

    if (isEdit && values.id) {
      const { error } = await supabase.from('pmo_center_plans').update(payload).eq('id', values.id);
      if (error) { toast(error.message, 'error'); throw error; }
      toast('บันทึกแก้ไขแผนงานเรียบร้อยแล้ว');
    } else {
      const { error } = await supabase.from('pmo_center_plans').insert([payload]);
      if (error) { toast(error.message, 'error'); throw error; }
      toast('สร้างแผนงานใหม่เรียบร้อยแล้ว');
    }
    loadPlans();
  };

  const handleDelete = async (row: Record<string, any>) => {
    const ok = await confirm({
      title: 'ยืนยันการลบแผนงาน',
      message: `ต้องการลบ "${row.title}" ใช่หรือไม่?`,
      confirmLabel: 'ลบแผนงาน',
      destructive: true,
    });
    if (!ok) return;

    const { error } = await supabase
      .from('pmo_center_plans')
      .update({ status: 'Deleted', updated_at: new Date().toISOString() })
      .eq('id', row.id);
    if (!error) {
      toast('ลบแผนงานเรียบร้อยแล้ว');
      loadPlans();
    }
  };

  return (
    <div className="space-y-5">
      <SearchToolbar
        value={searchTerm}
        onChange={(v) => { setSearchTerm(v); setPage(1); }}
        placeholder="ค้นหาชื่อแผนงาน หรือปี พ.ศ. ..."
        totalCount={totalItems}
        unitLabel="แผนงาน"
      />

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดแผนการดำเนินงานประจำปี..." />
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center text-slate-500">
          <CalendarRange className="h-10 w-10 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-base font-semibold text-slate-700">ยังไม่มีแผนการดำเนินงาน</p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {rows.map((r) => (
            <PlanCard
              key={r.id}
              row={r}
              showOwner={showOwner}
              onEdit={() => { setEditingRow(r); setModalOpen(true); }}
              onDelete={() => handleDelete(r)}
            />
          ))}
        </div>
      )}

      <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(totalItems / PAGE_SIZE))} onChange={setPage} />

      <PlanFormModal open={modalOpen} onClose={() => setModalOpen(false)} profile={profile} editingRow={editingRow} onSave={handleSave} />
    </div>
  );
}
