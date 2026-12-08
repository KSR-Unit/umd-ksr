'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import { Plus } from 'lucide-react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { TRAINING_DEMO_UNIT_CODE } from '@/config/trainingDemoCenter';
import { useDashboardHeader } from '@/context/DashboardHeaderContext';
import { isTrainingEnv } from '@/utils/env';
import type { ReportModuleConfig } from '@/types/domain';
import { REPORT_MODULES } from '@/config/reportModules';
import { fetchModuleLookups, saveModuleRecord } from '@/services/moduleService';
import { ReportRecordsTable } from '@/components/modules/ReportRecordsTable';
import { ReportRecordModal } from '@/components/modules/ReportRecordModal';
import { ModuleFilterBar } from '@/components/modules/ModuleFilterBar';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { useFeedback } from '@/components/ui/ToastProvider';

const PAGE_SIZE = 20;

export default function ModuleCrudPage({ params }: { params: Promise<{ module: string }> }) {
  const { module: slug } = use(params);
  const config = REPORT_MODULES[slug];
  if (!config) notFound();
  return <ModuleCrudContent config={config} />;
}

function ModuleCrudContent({ config }: { config: ReportModuleConfig }) {
  const { profile } = useAuth();
  const { toast, confirm } = useFeedback();

  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState({ province: '', caseFinal: '', dateFrom: '', dateTo: '' });
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Record<string, any> | null>(null);
  const [caseStatusMap, setCaseStatusMap] = useState<Record<string, string[]>>({});
  const [otherLawOptions, setOtherLawOptions] = useState<string[]>([]);

  useEffect(() => {
    fetchModuleLookups(config.slug).then((res) => {
      setCaseStatusMap(res.caseStatusMap);
      setOtherLawOptions(res.otherLawOptions);
    });
  }, [config.slug]);

  const fetchRows = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const effectiveProvince =
        profile.role === 'subadmin' && profile.province ? profile.province : filters.province;
      const selectJoin = effectiveProvince
        ? '*, app_user_profiles!inner(name, province)'
        : '*, app_user_profiles(name, province)';
      let query = supabase.from(config.table).select(selectJoin, { count: 'exact' }).eq('status', 'Active');

      if (profile.role === 'user') {
        query = isTrainingEnv() && profile.unit_code === TRAINING_DEMO_UNIT_CODE
          ? query.eq('unit_code', TRAINING_DEMO_UNIT_CODE)
          : query.eq('user_id', profile.id);
      } else if (isTrainingEnv()) query = query.neq('unit_code', TRAINING_DEMO_UNIT_CODE);
      if (effectiveProvince) query = query.eq('app_user_profiles.province', effectiveProvince);
      if (filters.caseFinal && config.slug === 'ems-reports') query = query.eq('case_final', filters.caseFinal);
      if (filters.dateFrom) query = query.gte(config.dateColumn, filters.dateFrom);
      if (filters.dateTo) query = query.lte(config.dateColumn, filters.dateTo);

      const term = searchTerm.trim();
      if (term) {
        const textCols = config.fields
          .filter((f) => ['text', 'textarea', 'datalist'].includes(f.type) && !f.adminOnly)
          .slice(0, 3)
          .map((f) => `${f.name}.ilike.%${term}%`);
        if (textCols.length > 0) query = query.or(textCols.join(','));
      }

      const from = (page - 1) * PAGE_SIZE;
      const { data, count, error } = await query
        .order(config.dateColumn, { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .range(from, from + PAGE_SIZE - 1);

      if (error) throw error;
      setRows((data as Record<string, any>[]) || []);
      setTotalItems(count || 0);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ดึงข้อมูลไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, config, page, searchTerm, filters, toast]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  useDashboardHeader(
    {
      title: config.title,
      subtitle: config.subtitle,
      actions: (
        <button
          type="button"
          onClick={() => { setEditingRow(null); setModalOpen(true); }}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>เพิ่มข้อมูลใหม่</span>
        </button>
      ),
    },
    [config.title, config.subtitle]
  );

  if (!profile) return null;

  const handleSave = async (formValues: Record<string, any>, isEdit: boolean) => {
    try {
      const msg = await saveModuleRecord(config, profile, formValues, isEdit);
      toast(msg);
      fetchRows();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
      throw err;
    }
  };

  const handleDelete = async (row: Record<string, any>) => {
    const ok = await confirm({
      title: 'ยืนยันการลบรายการ',
      message: 'รายการนี้จะถูกนำออกจากหน้าแสดงผล คุณต้องการดำเนินการต่อหรือไม่?',
      confirmLabel: 'ลบรายการ',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase
      .from(config.table)
      .update({ status: 'Deleted', updated_at: new Date().toISOString() })
      .eq('id', row.id);
    if (!error) {
      toast('ลบรายการเรียบร้อยแล้ว');
      fetchRows();
    }
  };

  return (
    <div className="space-y-5">
      <SearchToolbar value={searchTerm} onChange={(v) => { setSearchTerm(v); setPage(1); }} totalCount={totalItems} />

      <ModuleFilterBar
        isAdmin={profile.role === 'admin'}
        isEms={config.slug === 'ems-reports'}
        province={filters.province}
        caseFinal={filters.caseFinal}
        dateFrom={filters.dateFrom}
        dateTo={filters.dateTo}
        onChange={(next) => { setFilters(next); setPage(1); }}
      />

      {loading ? (
        <RlpdLoadingIndicator message={`กำลังโหลดข้อมูล${config.title}...`} />
      ) : (
        <ReportRecordsTable
          caption={config.title}
          columns={config.columns}
          rows={rows}
          role={profile.role}
          onEdit={(r) => { setEditingRow(r); setModalOpen(true); }}
          onDelete={handleDelete}
        />
      )}

      <PaginationBar page={page} totalPages={Math.max(1, Math.ceil(totalItems / PAGE_SIZE))} onChange={setPage} />

      <ReportRecordModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        config={config}
        profile={profile}
        editingRow={editingRow}
        caseStatusMap={caseStatusMap}
        otherLawOptions={otherLawOptions}
        onSave={handleSave}
      />
    </div>
  );
}
