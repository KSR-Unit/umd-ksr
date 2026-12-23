'use client';

import React, { useState } from 'react';
import { Download, Upload, Loader2, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isExcludedFromQuota15 } from '@/config/centerStandards';
import type { CenterCommittee, MasterCenter } from '@/types/staffCenters';
import { saveCommitteeMember } from '@/services/staffCentersService';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';
import { downloadCsv, parseCsvText } from '@/utils/csvHelper';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useFeedback } from '@/components/ui/ToastProvider';

interface Props {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  activeQuotaCount: number;
  maxQuota: number;
  onImported: () => void;
}

interface ParsedMemberRow {
  role: string;
  title: string;
  firstName: string;
  lastName: string;
  citizenId: string;
  phone: string;
  socialPosition: string;
  trainedMediator: boolean;
  trainedCommittee: boolean;
  batch: string;
  certNo: string;
  error?: string;
}

const CSV_TEMPLATE_HEADERS = [
  'ตำแหน่งในคณะทำงาน',
  'คำนำหน้า',
  'ชื่อ',
  'นามสกุล',
  'เลขบัตรประชาชน',
  'เบอร์โทรศัพท์',
  'ตำแหน่งทางสังคม',
  'ผ่านอบรมผู้ไกล่เกลี่ย(ใช่/ไม่)',
  'ผ่านอบรมคณะทำงาน(ใช่/ไม่)',
  'รุ่นที่อบรม',
  'เลขที่วุฒิบัตร',
];

function isTruthyThai(v?: string): boolean {
  const s = (v || '').trim().toLowerCase();
  return ['ใช่', 'ผ่าน', 'true', '1', 'yes', 'y'].includes(s);
}

export function CommitteeCsvImportModal({
  open,
  onClose,
  center,
  activeQuotaCount,
  maxQuota,
  onImported,
}: Props) {
  const { toast } = useFeedback();
  const [rows, setRows] = useState<ParsedMemberRow[]>([]);
  const [importing, setImporting] = useState(false);

  const handleDownloadTemplate = () => {
    downloadCsv(`แม่แบบคณะทำงาน_${center.center_code}.csv`, CSV_TEMPLATE_HEADERS, []);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvText(text);
    const seenCids = new Set<string>();

    const list: ParsedMemberRow[] = parsed.rows.map((r) => {
      const role = r['ตำแหน่งในคณะทำงาน'] || r['ตำแหน่ง'] || 'คณะทำงาน';
      const title = r['คำนำหน้า'] || '';
      const firstName = r['ชื่อ'] || '';
      const lastName = r['นามสกุล'] || '';
      const citizenId = (r['เลขบัตรประชาชน'] || '').replace(/\D/g, '');
      const phone = (r['เบอร์โทรศัพท์'] || r['เบอร์โทร'] || '').replace(/\D/g, '');
      const socialPosition = r['ตำแหน่งทางสังคม'] || '';
      const trainedMediator = isTruthyThai(r['ผ่านอบรมผู้ไกล่เกลี่ย(ใช่/ไม่)'] || r['ผ่านอบรมผู้ไกล่เกลี่ย']);
      const trainedCommittee = isTruthyThai(r['ผ่านอบรมคณะทำงาน(ใช่/ไม่)'] || r['ผ่านอบรมคณะทำงาน']);
      const batch = r['รุ่นที่อบรม'] || '';
      const certNo = r['เลขที่วุฒิบัตร'] || '';

      let error: string | undefined;
      if (!firstName || !lastName) error = 'ขาดชื่อหรือนามสกุล';
      else if (citizenId.length !== 13 || !isValidThaiCitizenId(citizenId)) error = 'เลขบัตร 13 หลักไม่ถูกต้อง';
      else if (seenCids.has(citizenId)) error = 'เลขบัตรซ้ำในไฟล์เดียวกัน';
      else if (phone && !/^0\d{9}$/.test(phone)) error = 'เบอร์มือถือต้องมี 10 หลักขึ้นต้นด้วย 0';

      if (citizenId) seenCids.add(citizenId);
      return { role, title, firstName, lastName, citizenId, phone, socialPosition, trainedMediator, trainedCommittee, batch, certNo, error };
    });
    setRows(list);
    e.target.value = '';
  };

  const validRows = rows.filter((r) => !r.error);
  const quotaNeeded = validRows.filter((r) => !isExcludedFromQuota15(r.role, 'active')).length;
  const remainingQuota = Math.max(0, maxQuota - activeQuotaCount);
  const quotaExceeded = quotaNeeded > remainingQuota;

  const handleImport = async () => {
    if (validRows.length === 0 || quotaExceeded) return;
    setImporting(true);
    let successCount = 0;
    const errors: string[] = [];

    try {
      const { data: sess } = await supabase.auth.getSession();
      const authHeaders = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sess.session?.access_token || ''}`,
      };
      for (const r of validRows) {
        const valRes = await fetch('/api/staff-centers/validate-committee', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            centerId: center.id,
            legacyCenterKey: center.legacy_rowkey,
            committeeRole: r.role,
            termStatus: 'active',
            citizenId: r.citizenId,
          }),
        });
        const valJson = await valRes.json();
        if (!valRes.ok) {
          errors.push(`${r.firstName} ${r.lastName}: ${valJson.error || 'ไม่ผ่านเกณฑ์'}`);
          continue;
        }
        const payload: Partial<CenterCommittee> = {
          center_id: center.id,
          legacy_center_key: center.legacy_rowkey,
          province: center.province,
          district: center.district,
          subdistrict: center.subdistrict,
          postcode: center.postcode,
          committee_role: r.role,
          title: r.title || null,
          first_name: r.firstName,
          last_name: r.lastName,
          citizen_id: r.citizenId,
          phone: r.phone || null,
          social_position: r.socialPosition || null,
          term_status: 'active',
          ethnicity: 'ไทย',
          nationality: 'ไทย',
          is_competent: true,
          has_no_imprisonment: true,
          is_trained_mediator: r.trainedMediator,
          is_trained_center_committee: r.trainedCommittee,
          training_batch: r.batch || null,
          certificate_no: r.certNo || null,
          order_no: center.order_no,
          order_year: center.order_year,
        };
        await saveCommitteeMember(payload);
        successCount += 1;
      }

      if (successCount > 0) {
        toast(`นำเข้าคณะทำงานสำเร็จ ${successCount.toLocaleString('th-TH')} คน`);
        onImported();
      }
      if (errors.length > 0) {
        toast(`ข้าม ${errors.length} รายชื่อ: ${errors[0]}`, 'error');
      } else {
        setRows([]);
        onClose();
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => { setRows([]); onClose(); }}
      title="นำเข้ารายชื่อคณะทำงานเป็นชุด (CSV)"
      subtitle={`${center.name} • โควตาคงเหลือ ${remainingQuota.toLocaleString('th-TH')} / ${maxQuota.toLocaleString('th-TH')} คน (ที่ปรึกษาไม่จำกัด)`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
          <button type="button" onClick={handleDownloadTemplate} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100">
            <Download className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <span>1. ดาวน์โหลดไฟล์แม่แบบ CSV</span>
          </button>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700">
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>2. เลือกไฟล์ CSV ที่กรอกแล้ว</span>
            <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
          </label>
        </div>

        {quotaExceeded && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>รายชื่อในไฟล์ใช้โควตา {quotaNeeded} คน เกินโควตาคงเหลือ ({remainingQuota} คน) กรุณาปรับลดหรือเปลี่ยนเป็นที่ปรึกษา</span>
          </div>
        )}

        {rows.length > 0 && (
          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
            {rows.map((r, idx) => (
              <div key={idx} className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${r.error ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-slate-200 bg-white text-slate-800'}`}>
                <div className="min-w-0">
                  <p className="truncate font-bold">{r.title}{r.firstName} {r.lastName} <span className="font-semibold text-blue-700">({r.role})</span></p>
                  <p className="text-[11px] text-slate-500">โทร: {r.phone || '-'} {r.error ? `• ${r.error}` : ''}</p>
                </div>
                {r.error ? <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={() => { setRows([]); onClose(); }} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="button" disabled={importing || validRows.length === 0 || quotaExceeded} onClick={handleImport} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>ยืนยันนำเข้า ({validRows.length.toLocaleString('th-TH')} รายชื่อ)</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
