'use client';

import React, { useState } from 'react';
import { CheckCircle2, Loader2, Upload } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { CenterCommittee } from '@/types/staffCenters';

interface Props {
  form: Partial<CenterCommittee>;
  mediatorCheck: 'idle' | 'checking' | 'found' | 'not_found';
  lockVerifiedTraining?: boolean;
  onUnlockTraining?: () => void;
  onTrainedChange: (checked: boolean) => void;
  onChange: (patch: Partial<CenterCommittee>) => void;
  onError: (msg: string) => void;
}

export function CommitteeTrainingSection({
  form,
  mediatorCheck,
  lockVerifiedTraining = false,
  onUnlockTraining,
  onTrainedChange,
  onChange,
  onError,
}: Props) {
  const [ocrLoading, setOcrLoading] = useState(false);

  const handleCertUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    onError('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/ai/ocr-certificate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({ fileBase64: base64, mimeType: file.type }),
      });
      const json = await res.json();
      if (!res.ok || !json.data) {
        onError(json.error || 'ไม่สามารถอ่านข้อมูลจากวุฒิบัตรได้');
        return;
      }
      onChange({
        training_batch: json.data.training_batch || form.training_batch || '',
        certificate_no: json.data.certificate_no || form.certificate_no || '',
        training_organizer: json.data.unit_training || form.training_organizer || '',
      });
    } catch {
      onError('เกิดข้อผิดพลาดในการสแกนวุฒิบัตร');
    } finally {
      setOcrLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
        <label className="flex items-center gap-2.5 font-medium text-slate-800">
          <input
            type="checkbox"
            checked={Boolean(form.is_trained_mediator)}
            onChange={(e) => onTrainedChange(e.target.checked)}
            className="h-4 w-4 rounded"
          />
          <span>ผ่านการอบรมผู้ไกล่เกลี่ยตาม พ.ร.บ. การไกล่เกลี่ยข้อพิพาท พ.ศ. 2562</span>
        </label>
        {mediatorCheck === 'checking' && (
          <p className="flex items-center gap-1.5 pl-6 text-xs text-blue-700">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />กำลังตรวจสอบประวัติผู้ไกล่เกลี่ยและคณะทำงาน...
          </p>
        )}
        {mediatorCheck === 'found' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pl-6 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" />พบข้อมูลในฐานข้อมูลและดึงมาเติมให้อัตโนมัติแล้ว
            </p>
            {lockVerifiedTraining && onUnlockTraining && (
              <button type="button" onClick={onUnlockTraining} className="font-bold text-blue-700 hover:underline">
                ปลดล็อกแก้ไขข้อมูลอบรม
              </button>
            )}
          </div>
        )}
        {form.is_trained_mediator && mediatorCheck === 'not_found' && (
          <div className="ml-6 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-semibold">ไม่พบรายชื่อในฐานข้อมูลผู้ไกล่เกลี่ย สามารถแนบวุฒิบัตรเพื่ออ่านข้อมูลอัตโนมัติ (OCR) หรือพิมพ์ระบุเอง</p>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 font-bold text-amber-900 hover:bg-amber-100">
              {ocrLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span>{ocrLoading ? 'กำลังสแกนวุฒิบัตร...' : 'แนบรูปวุฒิบัตร / PDF'}</span>
              <input type="file" accept="image/*,application/pdf" onChange={handleCertUpload} className="hidden" disabled={ocrLoading} />
            </label>
          </div>
        )}
        <label className="flex items-center gap-2.5 font-medium text-slate-800">
          <input type="checkbox" checked={Boolean(form.is_trained_center_committee)} onChange={(e) => onChange({ is_trained_center_committee: e.target.checked })} className="h-4 w-4 rounded" />
          <span>ผ่านการอบรมคณะทำงานบริหารศูนย์ฯ</span>
        </label>
        <label className="flex items-center gap-2.5 font-medium text-slate-800">
          <input type="checkbox" checked={form.is_competent !== false} onChange={(e) => onChange({ is_competent: e.target.checked })} className="h-4 w-4 rounded" />
          <span>ไม่เป็นคนไร้ความสามารถ / เสมือนไร้ความสามารถ / วิกลจริต</span>
        </label>
        <label className="flex items-center gap-2.5 font-medium text-slate-800">
          <input type="checkbox" checked={form.has_no_imprisonment !== false} onChange={(e) => onChange({ has_no_imprisonment: e.target.checked })} className="h-4 w-4 rounded" />
          <span>ไม่เคยรับโทษจำคุกโดยคำพิพากษาถึงที่สุดให้จำคุก</span>
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input aria-label="รุ่นที่อบรม" readOnly={lockVerifiedTraining} placeholder="รุ่นที่อบรม" value={form.training_batch || ''} onChange={(e) => onChange({ training_batch: e.target.value })} className={`min-h-11 rounded-xl border px-3 py-2 text-base ${lockVerifiedTraining ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-300'}`} />
        <input aria-label="เลขวุฒิบัตร" readOnly={lockVerifiedTraining} placeholder="เลขที่วุฒิบัตร" value={form.certificate_no || ''} onChange={(e) => onChange({ certificate_no: e.target.value })} className={`min-h-11 rounded-xl border px-3 py-2 text-base ${lockVerifiedTraining ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-300'}`} />
        <input aria-label="ผู้จัดอบรม" readOnly={lockVerifiedTraining} placeholder="ผู้จัดอบรม" value={form.training_organizer || ''} onChange={(e) => onChange({ training_organizer: e.target.value })} className={`min-h-11 rounded-xl border px-3 py-2 text-base ${lockVerifiedTraining ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-300'}`} />
      </div>
    </div>
  );
}
