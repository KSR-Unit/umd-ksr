'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { computeAutoRoundStatus } from '@/lib/awardRoundStatus';
import { DEFAULT_AWARD_DRIVE_FOLDER_URL, extractGoogleDriveFolderId } from '@/lib/driveFolderUrl';
import { resolveAwardEligibility, type AwardEligibilityConfig } from '@/config/awardCriteria';
import { formatThaiDate } from '@/utils/formatters';
import type { AwardRoundRecord } from './AwardRoundsPanel';

export function AwardScheduleTab({
  round,
  locked,
  onSave,
  onResumeAuto,
}: {
  round: AwardRoundRecord;
  locked: boolean;
  onSave: (patch: {
    start_date: string;
    end_date: string;
    welcome_message: string;
    regulation_link: string;
    eligibility_config: AwardEligibilityConfig;
  }) => Promise<void>;
  onResumeAuto?: () => Promise<void>;
}) {
  const initialElig = resolveAwardEligibility(round.eligibility_config, round.year);
  const savedFolderUrl = initialElig.drive_folder_url || DEFAULT_AWARD_DRIVE_FOLDER_URL;

  const [saving, setSaving] = useState(false);
  const [testingFolder, setTestingFolder] = useState(false);
  const [folderCheck, setFolderCheck] = useState<{ ok: boolean; msg: string } | null>(null);
  const [form, setForm] = useState({
    start_date: round.start_date ? String(round.start_date).slice(0, 10) : '',
    end_date: round.end_date ? String(round.end_date).slice(0, 10) : '',
    welcome_message: round.welcome_message || '',
    regulation_link: round.regulation_link || '',
    drive_folder_url: savedFolderUrl,
  });

  useEffect(() => {
    const elig = resolveAwardEligibility(round.eligibility_config, round.year);
    setForm({
      start_date: round.start_date ? String(round.start_date).slice(0, 10) : '',
      end_date: round.end_date ? String(round.end_date).slice(0, 10) : '',
      welcome_message: round.welcome_message || '',
      regulation_link: round.regulation_link || '',
      drive_folder_url: elig.drive_folder_url || DEFAULT_AWARD_DRIVE_FOLDER_URL,
    });
    setFolderCheck(null);
  }, [round]);

  const previewStatus = computeAutoRoundStatus(round.status, form.start_date, form.end_date);
  const trimmedRegLink = form.regulation_link.trim();
  const regLinkValid = /^https?:\/\//i.test(trimmedRegLink);
  const trimmedFolder = form.drive_folder_url.trim();
  const parsedFolderId = trimmedFolder ? extractGoogleDriveFolderId(trimmedFolder) : null;
  const folderUrlInvalid = trimmedFolder.length > 0 && !parsedFolderId;
  const folderChangedAfterSubs = (round.submission_count || 0) > 0 && trimmedFolder !== savedFolderUrl;

  const handleTestFolder = async () => {
    if (folderUrlInvalid) {
      setFolderCheck({ ok: false, msg: 'ลิงก์ไม่ถูกต้อง กรุณาวางลิงก์โฟลเดอร์ Google Drive (drive.google.com/drive/folders/...)' });
      return;
    }
    setTestingFolder(true);
    setFolderCheck(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/storage/check-drive-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify({ drive_folder_url: trimmedFolder }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
      setFolderCheck({ ok: Boolean(res.ok && json.ok), msg: json.message || json.error || 'ตรวจสอบไม่สำเร็จ' });
    } catch (err: unknown) {
      setFolderCheck({ ok: false, msg: err instanceof Error ? err.message : 'เชื่อมต่อไม่สำเร็จ' });
    } finally {
      setTestingFolder(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (folderUrlInvalid) {
      setFolderCheck({ ok: false, msg: 'กรุณาแก้ไขลิงก์โฟลเดอร์ Google Drive ให้ถูกต้องก่อนบันทึก' });
      return;
    }
    setSaving(true);
    try {
      const baseElig = resolveAwardEligibility(round.eligibility_config, round.year);
      await onSave({
        start_date: form.start_date,
        end_date: form.end_date,
        welcome_message: form.welcome_message,
        regulation_link: trimmedRegLink,
        eligibility_config: { ...baseElig, drive_folder_url: trimmedFolder || null },
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      {round.status === 'draft' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-bold">รอบปี {round.year} อยู่ในสถานะ “พักรับสมัครชั่วคราว”</p>
              <p>แม้จะตั้งวันเปิดรับสมัครเป็นวันนี้ ศูนย์จะยังไม่สามารถกดยื่นใบสมัครได้จนกว่าจะเปิดใช้โหมดอัตโนมัติตามวันที่</p>
            </div>
          </div>
          {onResumeAuto && (
            <button type="button" onClick={onResumeAuto} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700">
              <CheckCircle2 className="h-4 w-4" /><span>เปิดรับสมัครตามวันที่ทันที</span>
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-950">
        <div className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <div className="space-y-0.5">
            <p className="font-bold">สถานะรอบประกวดคำนวณอัตโนมัติตามวันเปิด–ปิดรับสมัคร</p>
            <p>
              ก่อนวันเปิด = รอเปิดรับสมัคร • ระหว่างวันที่ {form.start_date ? formatThaiDate(form.start_date, true) : '-'} ถึง {form.end_date ? formatThaiDate(form.end_date, true) : '-'} = กำลังเปิดรับสมัคร • หลังวันปิด = อยู่ระหว่างตรวจประเมิน
            </p>
          </div>
        </div>
        <span className={`shrink-0 rounded-full border px-3 py-1 font-bold ${previewStatus.badgeClass}`}>
          สถานะปัจจุบัน: {previewStatus.label}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="sch-start" className="block text-sm font-semibold text-slate-800">วันเปิดรับสมัคร</label>
          <input id="sch-start" type="date" required disabled={locked} value={form.start_date} onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base disabled:bg-slate-100" />
        </div>
        <div className="space-y-1">
          <label htmlFor="sch-end" className="block text-sm font-semibold text-slate-800">วันปิดรับสมัคร</label>
          <input id="sch-end" type="date" required disabled={locked} value={form.end_date} onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base disabled:bg-slate-100" />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="sch-msg" className="block text-sm font-semibold text-slate-800">ข้อความประกาศต้อนรับหน้าศูนย์</label>
        <textarea id="sch-msg" rows={3} disabled={locked} value={form.welcome_message} onChange={(e) => setForm((p) => ({ ...p, welcome_message: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-base disabled:bg-slate-100" />
      </div>

      <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <label htmlFor="sch-link" className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <FileText className="h-4 w-4 text-blue-600" />
          <span>ลิงก์ดาวน์โหลดหลักเกณฑ์ / เอกสารประกาศทางการ</span>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="sch-link" type="url" disabled={locked} placeholder="https://drive.google.com/file/d/..." value={form.regulation_link} onChange={(e) => setForm((p) => ({ ...p, regulation_link: e.target.value }))} className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base disabled:bg-slate-100" />
          {regLinkValid ? (
            <a href={trimmedRegLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50">
              <span>เปิดเอกสาร</span><ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <span className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-bold text-slate-400">
              <span>เปิดเอกสาร</span><ExternalLink className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      </div>

      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <label htmlFor="sch-drive" className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <FolderOpen className="h-4 w-4 text-blue-600" />
          <span>ลิงก์โฟลเดอร์ Google Drive เก็บหลักฐานประจำรอบปี {round.year}</span>
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input id="sch-drive" type="url" disabled={locked} placeholder="https://drive.google.com/drive/folders/..." value={form.drive_folder_url} onChange={(e) => { setForm((p) => ({ ...p, drive_folder_url: e.target.value })); setFolderCheck(null); }} className={`min-w-0 flex-1 rounded-xl border bg-white px-3.5 py-2.5 text-base disabled:bg-slate-100 ${folderUrlInvalid ? 'border-rose-400' : 'border-slate-300'}`} />
          <div className="flex shrink-0 flex-wrap gap-2">
            {parsedFolderId ? (
              <a href={`https://drive.google.com/drive/folders/${parsedFolderId}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50">
                <span>เปิดโฟลเดอร์</span><ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-400">
                <span>เปิดโฟลเดอร์</span><ExternalLink className="h-3.5 w-3.5" />
              </span>
            )}
            <button type="button" disabled={testingFolder || folderUrlInvalid} onClick={handleTestFolder} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50">
              {testingFolder ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4 text-emerald-600" />}
              <span>ทดสอบเชื่อมต่อ</span>
            </button>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-slate-600">
          ระบบจะสร้างโฟลเดอร์ย่อยอัตโนมัติเป็น <span className="font-semibold text-slate-800">{round.year} / ชื่อที่ตั้งและรหัสศูนย์</span> โดยไม่ต้องแก้ Apps Script อีก หากใช้โฟลเดอร์จากบัญชี Google อื่น กรุณาแชร์สิทธิ์ <strong>ผู้แก้ไข (Editor)</strong> ให้บัญชีเจ้าของ Apps Script และกดทดสอบก่อนบันทึก
        </p>
        {folderChangedAfterSubs && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-semibold text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>รอบปี {round.year} มีศูนย์ส่งใบสมัครแล้ว {(round.submission_count || 0).toLocaleString('th-TH')} แห่ง การเปลี่ยนโฟลเดอร์ไม่กระทบไฟล์เดิม แต่ไฟล์ที่อัปโหลดใหม่จะไปลงโฟลเดอร์ใหม่</span>
          </div>
        )}
        {folderCheck && (
          <div className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs font-semibold ${folderCheck.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
            {folderCheck.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />}
            <span>{folderCheck.msg}</span>
          </div>
        )}
      </div>

      {!locked && (
        <div className="flex justify-end">
          <button type="submit" disabled={saving || folderUrlInvalid} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>บันทึกวันรับสมัครและประกาศปี {round.year}</span>
          </button>
        </div>
      )}
    </form>
  );
}
