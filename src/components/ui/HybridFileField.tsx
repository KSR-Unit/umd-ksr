'use client';

import React, { useState, useRef } from 'react';
import { Upload, Link2, ExternalLink, Loader2, Trash2, Sparkles, AlertTriangle, Eye, Clock, RotateCcw } from 'lucide-react';
import { uploadHybridFile, validateHybridFile } from '@/utils/hybridStorage';
import { useFeedback } from './ToastProvider';

interface HybridFileFieldProps {
  label: string;
  value: string;
  onChange: (url: string) => void;
  folderPrefix: string;
  userId: string;
  disabled?: boolean;
  onCertificateScan?: (base64: string, mimeType: string) => Promise<void>;
  scanningCert?: boolean;
  externalMode?: 'upload' | 'cloud';
  hideModeToggle?: boolean;
  compact?: boolean;
  deferred?: boolean;
  pendingFile?: File | null;
  pendingRemoved?: boolean;
  onPendingFileChange?: (file: File | null) => void;
  onMarkRemoveExisting?: (remove: boolean) => void;
}

/**
 * ช่องแนบไฟล์ตามกฎ Hybrid Storage Strategy (AGENTS.md):
 * 1. โหมดอัปโหลดไฟล์: บีบอัดภาพเป็น WebP (<=1280px) อัตโนมัติ และจำกัด PDF <= 3 MB
 * 2. โหมดลิงก์คลาวด์ภายนอก: วางลิงก์ Google Drive / OneDrive พร้อมคำเตือนตั้งค่าสาธารณะ
 */
export function HybridFileField({
  label,
  value,
  onChange,
  folderPrefix,
  userId,
  disabled = false,
  onCertificateScan,
  scanningCert = false,
  externalMode,
  hideModeToggle = false,
  compact = false,
  deferred = false,
  pendingFile = null,
  pendingRemoved = false,
  onPendingFileChange,
  onMarkRemoveExisting,
}: HybridFileFieldProps) {
  const [mode, setMode] = useState<'upload' | 'cloud'>('upload');
  const activeMode = externalMode ?? mode;
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useFeedback();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (deferred && onPendingFileChange) {
      const errMsg = validateHybridFile(file);
      if (errMsg) {
        setUploadError(errMsg);
        toast(errMsg, 'error');
        if (errMsg.includes('3 MB')) setMode('cloud');
      } else {
        setUploadError('');
        onPendingFileChange(file);
      }
      e.target.value = '';
      return;
    }

    setUploading(true);
    setUploadError('');
    try {
      // หากมีฟีเจอร์สแกนใบเกียรติบัตร เตรียมข้อมูลส่งสแกนควบคู่กันได้
      if (onCertificateScan) {
        const reader = new FileReader();
        reader.onload = async () => {
          const resStr = String(reader.result || '');
          const b64 = resStr.split(',')[1];
          if (b64) await onCertificateScan(b64, file.type || 'image/jpeg');
        };
        reader.readAsDataURL(file);
      }

      const { publicUrl } = await uploadHybridFile(file, folderPrefix, userId);
      onChange(publicUrl);
      toast('แนบไฟล์เรียบร้อยแล้ว');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'อัปโหลดไม่สำเร็จ';
      setUploadError(msg);
      toast(msg, 'error');
      if (msg.includes('3 MB') || msg.includes('5 MB')) setMode('cloud');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className={compact ? 'space-y-1.5 pt-1' : 'space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4'}>
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-800">{label}</span>
          {!disabled && !hideModeToggle && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode('upload')}
                className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                  activeMode === 'upload' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                อัปโหลดรูป / PDF
              </button>
              <button
                type="button"
                onClick={() => setMode('cloud')}
                className={`rounded-lg px-2.5 py-1.5 font-semibold transition ${
                  activeMode === 'cloud' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                วางลิงก์คลาวด์
              </button>
            </div>
          )}
        </div>
      )}

      {pendingFile && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2">
          <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-indigo-900">
            <Clock className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
            <span className="truncate">
              รออัปโหลด: {pendingFile.name} ({(pendingFile.size / 1024 / 1024 >= 1 ? `${(pendingFile.size / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.round(pendingFile.size / 1024))} KB`)})
            </span>
          </div>
          {!disabled && onPendingFileChange && (
            <button
              type="button"
              onClick={() => onPendingFileChange(null)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
            >
              ยกเลิก
            </button>
          )}
        </div>
      )}

      {value && value.startsWith('http') && !pendingRemoved && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
          <a
            href={value}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline"
          >
            <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{pendingFile ? 'ไฟล์เดิม (จะแทนที่เมื่อบันทึก)' : 'เปิดดูเอกสาร'}</span>
          </a>
          {!disabled && (
            <button
              type="button"
              onClick={() => {
                if (deferred && onMarkRemoveExisting) onMarkRemoveExisting(true);
                else onChange('');
              }}
              aria-label="ลบไฟล์แนบ"
              title="ลบไฟล์แนบ"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {deferred && pendingRemoved && value && value.startsWith('http') && !pendingFile && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          <span>จะลบไฟล์เดิมเมื่อกดบันทึก</span>
          {!disabled && onMarkRemoveExisting && (
            <button
              type="button"
              onClick={() => onMarkRemoveExisting(false)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
            >
              <RotateCcw className="h-3 w-3" /><span>คืนไฟล์เดิม</span>
            </button>
          )}
        </div>
      )}

      {!disabled && activeMode === 'upload' && !(compact && !deferred && value && value.startsWith('http')) && (
        <div>
          <button
            type="button"
            disabled={uploading || scanningCert}
            onClick={() => fileInputRef.current?.click()}
            className={
              compact
                ? 'flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-300 bg-blue-50/50 px-3 py-2 text-center hover:border-blue-500 hover:bg-blue-50 disabled:opacity-60'
                : 'flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-white px-4 py-4 text-center hover:border-blue-400 hover:bg-blue-50/40 disabled:opacity-60'
            }
          >
            {uploading || scanningCert ? (
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-600">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>
                  {scanningCert ? 'กำลังอ่านข้อมูล...' : 'กำลังอัปโหลด...'}
                </span>
              </div>
            ) : compact ? (
              <>
                <Upload className="h-4 w-4 text-blue-600" aria-hidden="true" />
                <span className="text-xs font-bold text-blue-700">
                  {pendingFile || (value && value.startsWith('http') && !pendingRemoved) ? 'เปลี่ยนไฟล์' : 'แนบไฟล์'}
                </span>
              </>
            ) : (
              <>
                <Upload className="h-6 w-6 text-blue-600" aria-hidden="true" />
                <span className="text-sm font-semibold text-slate-800">
                  แตะเพื่อเลือกรูปภาพ หรือไฟล์ PDF (ไม่เกิน 3 MB)
                </span>
                <span className="text-xs text-slate-500">
                  {onCertificateScan
                    ? 'แนบรูปเกียรติบัตรเพื่อให้ระบบอ่านชื่อหลักสูตรและวันที่ให้อัตโนมัติ'
                    : 'รูปถ่ายจะถูกย่อขนาดอัตโนมัติเพื่อความรวดเร็วบนมือถือ'}
                </span>
              </>
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            tabIndex={-1}
            aria-hidden="true"
            accept="image/*,.pdf,application/pdf"
            onChange={handleFileChange}
            disabled={uploading || scanningCert}
            className="hidden"
          />
          {onCertificateScan && !scanningCert && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-indigo-700">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>รองรับการสแกนข้อความจากภาพเกียรติบัตรลงฟอร์มอัตโนมัติ</span>
            </p>
          )}
        </div>
      )}

      {uploadError && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700">
          {uploadError}
        </p>
      )}

      {!disabled && activeMode === 'cloud' && (
        <div className="space-y-2">
          <div className={compact ? 'grid grid-cols-2 gap-1.5' : 'flex flex-col gap-2 sm:flex-row sm:items-center'}>
            <div className="relative flex flex-1 items-center">
              {!compact && <Link2 className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />}
              <input
                type="url"
                value={value.includes('/storage/v1/object/') ? '' : value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={compact ? 'วางลิงก์...' : 'วางลิงก์ Google Drive หรือ OneDrive ที่นี่...'}
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                className={`w-full rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:outline-none ${
                  compact ? 'px-2.5 py-2 text-xs' : 'min-h-[44px] py-2.5 pr-3.5 pl-10 text-base'
                }`}
              />
            </div>
            <a
              href="https://drive.google.com/drive/my-drive"
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 font-bold text-blue-700 hover:bg-blue-100 ${
                compact ? 'px-2 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
              }`}
            >
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{compact ? 'Google Drive' : 'เปิด Google Drive'}</span>
            </a>
          </div>
          {!compact && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                <strong>ข้อควรระวัง:</strong> สำหรับไฟล์ใหญ่เกิน 3 MB หรือโฟลเดอร์รูปภาพ กรุณาตั้งค่าการแชร์ลิงก์เป็น{' '}
                <strong>&ldquo;ทุกคนที่มีลิงก์สามารถดูได้&rdquo;</strong> เพื่อให้เจ้าหน้าที่จังหวัดและผู้บริหารเปิดตรวจได้โดยไม่ติดสิทธิ์
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
