'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { ReportModuleConfig, UserProfile } from '@/types/domain';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { CenterOwnerSelect } from '@/components/ui/CenterOwnerSelect';
import { SmartAiFillBox } from '@/components/ui/SmartAiFillBox';
import { DynamicFormField } from '@/components/modules/DynamicFormField';
import { useFeedback } from '@/components/ui/ToastProvider';
import { useAutoReporter } from '@/hooks/useAutoReporter';
import { isFutureDateBangkok } from '@/utils/formatters';

interface ReportRecordModalProps {
  open: boolean;
  onClose: () => void;
  config: ReportModuleConfig;
  profile: UserProfile;
  editingRow: Record<string, any> | null;
  caseStatusMap: Record<string, string[]>;
  otherLawOptions: string[];
  onSave: (payload: Record<string, any>, isEdit: boolean) => Promise<void>;
}

export function ReportRecordModal({
  open,
  onClose,
  config,
  profile,
  editingRow,
  caseStatusMap,
  otherLawOptions,
  onSave,
}: ReportRecordModalProps) {
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [scanningCert, setScanningCert] = useState(false);
  const { toast } = useFeedback();
  const autoReporter = useAutoReporter(profile);

  const canSeeAdminFields = profile.role === 'admin' || profile.role === 'subadmin';

  useEffect(() => {
    if (!open) return;
    if (editingRow) {
      setForm({ ...editingRow });
    } else {
      const today = new Date().toISOString().split('T')[0];
      setForm({
        user_id: profile.id,
        unit_code: profile.unit_code,
        [config.dateColumn]: today,
        start_date_mediation: today,
        reporter_name: '',
        reporter_phone: profile.phone || '',
        training_format: 'ออนไซต์',
        case_type: 'ข้อพิพาททางแพ่ง',
        case_final: 'ตกลงกันได้',
        action_type: 'ให้ข้อแนะนำ',
        value_in_dispute: 0,
      });
    }
  }, [open, editingRow, profile, config]);

  const handleFieldChange = (key: string, val: any) => {
    setForm((prev) => ({
      ...prev,
      [key]: val,
      ...(key === 'case_type' ? { case_status: '' } : {}),
    }));
  };

  const handleCertOcr = async (base64: string, mimeType: string) => {
    setScanningCert(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/ai/ocr-certificate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({ fileBase64: base64, mimeType }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setForm((prev) => ({ ...prev, ...json.data }));
        toast('อ่านข้อมูลจากใบเกียรติบัตรลงฟอร์มเรียบร้อยแล้ว');
      }
    } catch {
      // ignore OCR failure
    } finally {
      setScanningCert(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of config.fields) {
      if (f.type === 'date' && isFutureDateBangkok(form[f.name])) {
        toast(`ไม่สามารถระบุ "${f.label}" เกินวันปัจจุบันได้`, 'error');
        return;
      }
    }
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

  const visibleFields = config.fields.filter((f) => {
    if (f.adminOnly && !canSeeAdminFields) return false;
    if (autoReporter.ready && (f.name === 'reporter_name' || f.name === 'reporter_phone')) return false;
    return true;
  });
  const aiSpecs = visibleFields
    .filter((f) => f.type !== 'file')
    .map((f) => ({ name: f.name, label: f.label, options: f.options?.map((o) => o.value) }));

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editingRow ? `แก้ไขข้อมูล${config.title}` : `เพิ่ม${config.title}`}
      subtitle={config.subtitle}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <CenterOwnerSelect
          currentProfile={profile}
          value={form.user_id || profile.id}
          onChange={(uid, ucode) => setForm((p) => ({ ...p, user_id: uid, unit_code: ucode }))}
        />

        <SmartAiFillBox
          fields={aiSpecs}
          onParsed={(parsed) => setForm((prev) => ({ ...prev, ...parsed }))}
        />

        {visibleFields.map((field) => {
          if (field.showWhen && form[field.showWhen.field] !== field.showWhen.equals) return null;
          return (
            <DynamicFormField
              key={field.name}
              field={field}
              value={form[field.name]}
              onChange={handleFieldChange}
              folderPrefix={config.slug}
              userId={form.user_id || profile.id}
              dynamicOptions={field.name === 'case_status' ? caseStatusMap[form.case_type] || [] : undefined}
              datalistOptions={otherLawOptions}
              onCertificateScan={config.enableCertOcr ? handleCertOcr : undefined}
              scanningCert={scanningCert}
            />
          );
        })}

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            <span>บันทึกข้อมูล</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
