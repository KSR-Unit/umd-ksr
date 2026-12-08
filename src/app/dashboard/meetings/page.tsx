'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { TRAINING_DEMO_UNIT_CODE } from '@/config/trainingDemoCenter';
import { useDashboardHeader } from '@/context/DashboardHeaderContext';
import { isTrainingEnv } from '@/utils/env';
import { MeetingFormModal } from '@/components/meetings/MeetingFormModal';
import { MeetingQrModal } from '@/components/meetings/MeetingQrModal';
import { MeetingsTable } from '@/components/meetings/MeetingsTable';
import { SearchToolbar } from '@/components/ui/SearchToolbar';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { useFeedback } from '@/components/ui/ToastProvider';

const PAGE_SIZE = 20;

export default function MeetingsPage() {
  const { profile } = useAuth();
  const { toast, confirm } = useFeedback();

  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<Record<string, any> | null>(null);
  const [qrRow, setQrRow] = useState<Record<string, any> | null>(null);

  const loadMeetings = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      let q = supabase
        .from('mediation_meetings')
        .select('*, app_user_profiles(name, province)', { count: 'exact' })
        .eq('status', 'Active');

      if (profile.role === 'user') {
        q = isTrainingEnv() && profile.unit_code === TRAINING_DEMO_UNIT_CODE
          ? q.eq('unit_code', TRAINING_DEMO_UNIT_CODE)
          : q.eq('user_id', profile.id);
      } else if (isTrainingEnv()) q = q.neq('unit_code', TRAINING_DEMO_UNIT_CODE);
      const term = searchTerm.trim();
      if (term) {
        q = q.or(`meeting_name.ilike.%${term}%,location.ilike.%${term}%,summary.ilike.%${term}%`);
      }

      const from = (page - 1) * PAGE_SIZE;
      const { data, count, error } = await q
        .order('meeting_date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .range(from, from + PAGE_SIZE - 1);

      if (error) throw error;
      setRows(data || []);
      setTotalItems(count || 0);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดข้อมูลการประชุมไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [profile, page, searchTerm, toast]);

  useEffect(() => {
    loadMeetings();
  }, [loadMeetings]);

  useDashboardHeader(
    {
      title: 'การประชุมคณะทำงาน',
      subtitle: 'บันทึกสรุปการประชุมอย่างรวดเร็ว หรือเปิด QR Code ให้คณะทำงานสแกนลงชื่อเข้าประชุม',
      actions: (
        <button
          type="button"
          onClick={() => { setEditingRow(null); setFormOpen(true); }}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>บันทึกการประชุม</span>
        </button>
      ),
    },
    []
  );

  if (!profile) return null;

  const handleSave = async (values: Record<string, any>, isEdit: boolean) => {
    const keys = [
      'user_id', 'unit_code', 'meeting_date', 'meeting_name', 'location', 'summary',
      'agenda_1', 'agenda_2', 'agenda_3', 'agenda_4', 'agenda_5',
      'recorder_name', 'reporter_name', 'reporter_position', 'reporter_phone', 'file_link',
    ];
    const payload: Record<string, any> = { status: 'Active', updated_at: new Date().toISOString() };
    for (const k of keys) {
      if (values[k] !== undefined) payload[k] = values[k] === '' ? null : values[k];
    }

    if (isEdit && values.id) {
      const { error } = await supabase.from('mediation_meetings').update(payload).eq('id', values.id);
      if (error) { toast(error.message, 'error'); throw error; }
      toast('แก้ไขข้อมูลการประชุมเรียบร้อยแล้ว');
    } else {
      payload.user_id = payload.user_id || profile.id;
      payload.unit_code = payload.unit_code || profile.unit_code;
      const { error } = await supabase.from('mediation_meetings').insert([payload]);
      if (error) { toast(error.message, 'error'); throw error; }
      toast('บันทึกการประชุมใหม่เรียบร้อยแล้ว');
    }
    loadMeetings();
  };

  const handleDelete = async (row: Record<string, any>) => {
    const ok = await confirm({
      title: 'ยืนยันการลบการประชุม',
      message: `ต้องการลบ "${row.meeting_name}" ใช่หรือไม่?`,
      confirmLabel: 'ลบรายการ',
      destructive: true,
    });
    if (!ok) return;

    const { error } = await supabase
      .from('mediation_meetings')
      .update({ status: 'Deleted', updated_at: new Date().toISOString() })
      .eq('id', row.id);
    if (!error) {
      toast('ลบรายการเรียบร้อยแล้ว');
      loadMeetings();
    }
  };

  return (
    <div className="space-y-5">
      <SearchToolbar
        value={searchTerm}
        onChange={(v) => { setSearchTerm(v); setPage(1); }}
        placeholder="ค้นหาหัวข้อประชุม หรือสถานที่..."
        totalCount={totalItems}
        unitLabel="ครั้ง"
      />

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดข้อมูลการประชุมคณะทำงาน..." />
      ) : (
        <MeetingsTable
          rows={rows}
          showOwner={profile.role === 'admin' || profile.role === 'subadmin'}
          onQr={setQrRow}
          onEdit={(r) => { setEditingRow(r); setFormOpen(true); }}
          onDelete={handleDelete}
        />
      )}

      <PaginationBar
        page={page}
        totalPages={Math.max(1, Math.ceil(totalItems / PAGE_SIZE))}
        onChange={setPage}
      />

      <MeetingFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        profile={profile}
        editingRow={editingRow}
        onSave={handleSave}
      />

      <MeetingQrModal open={Boolean(qrRow)} onClose={() => setQrRow(null)} meeting={qrRow} />
    </div>
  );
}
