'use client';

import React, { useEffect, useState } from 'react';
import { Save, Loader2 } from 'lucide-react';
import type { UserProfile } from '@/types/domain';
import { getTodayBangkokISO } from '@/utils/formatters';
import { useAutoReporter } from '@/hooks/useAutoReporter';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { CenterOwnerSelect } from '@/components/ui/CenterOwnerSelect';
import { SmartAiFillBox } from '@/components/ui/SmartAiFillBox';
import { HybridFileField } from '@/components/ui/HybridFileField';
import { MeetingAgendasSection, MEETING_AGENDAS } from './MeetingAgendasSection';

interface MeetingFormModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  editingRow: Record<string, any> | null;
  onSave: (payload: Record<string, any>, isEdit: boolean) => Promise<void>;
}

export function MeetingFormModal({
  open,
  onClose,
  profile,
  editingRow,
  onSave,
}: MeetingFormModalProps) {
  const [mode, setMode] = useState<'quick' | 'full'>('quick');
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const autoReporter = useAutoReporter(profile);

  useEffect(() => {
    if (!open) return;
    if (editingRow) {
      setForm({ ...editingRow });
      setMode(MEETING_AGENDAS.some((a) => Boolean(editingRow[a.key])) ? 'full' : 'quick');
    } else {
      setForm({
        user_id: profile.id,
        unit_code: profile.unit_code,
        meeting_date: new Date().toISOString().split('T')[0],
        meeting_name: '',
        location: '',
        summary: '',
        reporter_name: '',
        reporter_position: 'ประธานคณะทำงาน',
        recorder_name: '',
        reporter_phone: profile.phone || '',
        file_link: '',
      });
      setMode('quick');
    }
  }, [open, editingRow, profile]);

  const setField = (k: string, v: any) => setForm((p) => ({ ...p, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = autoReporter.ready
        ? {
            ...form,
            reporter_name: form.reporter_name || autoReporter.name,
            reporter_phone: form.reporter_phone || autoReporter.phone,
          }
        : form;
      await onSave(payload, Boolean(editingRow));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingRow ? 'แก้ไขข้อมูลการประชุม' : 'บันทึกการประชุมคณะทำงาน'}
      subtitle="เลือกโหมดรายงานสรุปด่วน 1 นาที หรือจดครบ 5 วาระเพื่อพิมพ์รายงาน"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div role="tablist" aria-label="รูปแบบการบันทึกประชุม" className="tablist-scroller border-b border-slate-200">
          <button type="button" role="tab" aria-selected={mode === 'quick'} onClick={() => setMode('quick')} className="px-4 py-2.5 text-sm font-bold text-slate-600">
            1. รายงานด่วน (สรุปสั้น)
          </button>
          <button type="button" role="tab" aria-selected={mode === 'full'} onClick={() => setMode('full')} className="px-4 py-2.5 text-sm font-bold text-slate-600">
            2. จดครบ 5 วาระ & ออกไฟล์ Word
          </button>
        </div>

        <CenterOwnerSelect
          currentProfile={profile}
          value={form.user_id || profile.id}
          onChange={(uid, ucode) => setForm((p) => ({ ...p, user_id: uid, unit_code: ucode }))}
        />

        <SmartAiFillBox
          fields={[
            { name: 'meeting_name', label: 'หัวข้อการประชุม' },
            { name: 'meeting_date', label: 'วันที่ประชุม' },
            { name: 'location', label: 'สถานที่จัดประชุม' },
            { name: 'summary', label: 'สรุปมติที่ประชุม' },
            { name: 'reporter_name', label: 'ชื่อผู้รายงาน' },
            { name: 'reporter_phone', label: 'เบอร์โทรผู้รายงาน' },
          ]}
          onParsed={(data) => setForm((p) => ({ ...p, ...data }))}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="m-name" className="block text-sm font-semibold text-slate-800">เรื่อง / หัวข้อการประชุม <span className="text-red-600">*</span></label>
            <input id="m-name" type="text" required value={form.meeting_name || ''} onChange={(e) => setField('meeting_name', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="m-date" className="block text-sm font-semibold text-slate-800">วันที่ประชุม <span className="text-red-600">*</span></label>
            <input id="m-date" type="date" required max={getTodayBangkokISO()} value={form.meeting_date || ''} onChange={(e) => setField('meeting_date', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="m-loc" className="block text-sm font-semibold text-slate-800">สถานที่จัดประชุม <span className="text-red-600">*</span></label>
            <input id="m-loc" type="text" required value={form.location || ''} onChange={(e) => setField('location', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="m-sum" className="block text-sm font-semibold text-slate-800">สรุปมติหรือประเด็นสำคัญ</label>
          <textarea id="m-sum" rows={3} value={form.summary || ''} onChange={(e) => setField('summary', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" />
        </div>

        {mode === 'full' && <MeetingAgendasSection form={form} onChange={setField} />}

        <HybridFileField
          label="รูปถ่ายการประชุม หรือไฟล์รายงานการประชุม"
          value={form.file_link || ''}
          onChange={(url) => setField('file_link', url)}
          folderPrefix="meetings"
          userId={form.user_id || profile.id}
        />

        {!autoReporter.ready && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="m-rep" className="block text-sm font-semibold text-slate-800">ชื่อผู้รายงาน <span className="text-red-600">*</span></label>
              <input id="m-rep" type="text" required value={form.reporter_name || ''} onChange={(e) => setField('reporter_name', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" />
            </div>
            <div className="space-y-1">
              <label htmlFor="m-phone" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์ผู้รายงาน <span className="text-red-600">*</span></label>
              <input id="m-phone" type="tel" maxLength={10} pattern="0[0-9]{9}" placeholder="เช่น 0812345678" inputMode="tel" required value={form.reporter_phone || ''} onChange={(e) => setField('reporter_phone', e.target.value)} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base" />
            </div>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            <span>บันทึกการประชุม</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
