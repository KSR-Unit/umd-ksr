'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Mail, Search, UserCheck } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';

interface PostalCandidate {
  center_code: string;
  name: string;
  province: string;
  district: string;
  subdistrict: string;
  is_approved: boolean;
  grade: string | null;
  score: number | null;
  chairman_name: string;
}

export function PostalSubmissionModal({
  open,
  onClose,
  targetYear,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  targetYear: string;
  onSaved: () => void;
}) {
  const { toast } = useFeedback();
  const [saving, setSaving] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [includeAll, setIncludeAll] = useState(false);
  const [approvedTotal, setApprovedTotal] = useState(0);
  const [candidates, setCandidates] = useState<PostalCandidate[]>([]);
  const [centerSearch, setCenterSearch] = useState('');
  const [selectedCenter, setSelectedCenter] = useState<PostalCandidate | null>(null);

  const [form, setForm] = useState({
    unit_code: '',
    submission_channel: 'postal' as 'postal' | 'walkin',
    postal_tracking_no: '',
    postal_received_date: new Date().toISOString().slice(0, 10),
    postal_attachment_url: '',
    certified_by_name: '',
    total_score: 0,
    previously_awarded: false,
    previous_award_year: '',
    continuation_note: '',
  });

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoadingList(true);
    supabase.auth.getSession().then(async ({ data: sess }) => {
      try {
        const res = await fetch(
          `/api/award/eligibility-meta?mode=postal_candidates&year=${encodeURIComponent(targetYear)}&include_all=${includeAll ? '1' : '0'}`,
          { headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` } }
        );
        const json = await res.json().catch(() => ({}));
        if (!alive) return;
        setApprovedTotal(Number(json.approved_total) || 0);
        setCandidates(Array.isArray(json.candidates) ? json.candidates : []);
      } finally {
        if (alive) setLoadingList(false);
      }
    });
    return () => { alive = false; };
  }, [open, targetYear, includeAll]);

  const filteredCandidates = useMemo(() => {
    const q = centerSearch.trim().toLowerCase();
    if (!q) return candidates.slice(0, 60);
    return candidates
      .filter((c) => c.center_code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.province.toLowerCase().includes(q) || c.chairman_name.toLowerCase().includes(q))
      .slice(0, 60);
  }, [candidates, centerSearch]);

  const handleSelectCenter = (c: PostalCandidate) => {
    setSelectedCenter(c);
    setForm((p) => ({
      ...p,
      unit_code: c.center_code,
      certified_by_name: c.chairman_name || '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.unit_code.trim() || !form.certified_by_name.trim()) {
      toast('กรุณาเลือกศูนย์และระบุชื่อประธานผู้ลงนามในเอกสาร', 'error');
      return;
    }
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/award/postal-submission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify({ ...form, year: targetYear }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(json.error || 'บันทึกใบสมัครไม่สำเร็จ', 'error');
        return;
      }
      toast(`รับเข้าใบสมัครแบบรูปเล่มของ ${json.submission?.unit_code || form.unit_code} เรียบร้อยแล้ว`);
      setSelectedCenter(null);
      setCenterSearch('');
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const validAttachUrl = /^https?:\/\//i.test(form.postal_attachment_url.trim());

  return (
    <ModalDialog open={open} onClose={onClose} title={`บันทึกใบสมัครแบบรูปเล่ม (ไปรษณีย์ / ยื่นด้วยตนเอง) ปี ${targetYear}`} maxWidthClass="max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ps-search" className="text-xs font-bold text-slate-800">
              เลือกศูนย์ไกล่เกลี่ยฯ ที่ส่งเอกสาร <span className="text-red-600">*</span>
            </label>
            <span className="text-[11px] font-semibold text-slate-500">
              {includeAll
                ? `แสดงศูนย์ขึ้นทะเบียนทั้งหมด (${candidates.length.toLocaleString('th-TH')} ศูนย์ที่ยังไม่ยื่น)`
                : `คัดจากบัญชีอนุมัติสิทธิ์ปี ${targetYear} (${candidates.length.toLocaleString('th-TH')} / ${approvedTotal.toLocaleString('th-TH')} ศูนย์)`}
            </span>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input id="ps-search" type="text" placeholder="พิมพ์ค้นหารหัสศูนย์ / ชื่อศูนย์ / จังหวัด / ชื่อประธาน..." value={centerSearch} onChange={(e) => setCenterSearch(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-base sm:text-sm" />
          </div>

          {selectedCenter && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
              <div>
                <p className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>{selectedCenter.center_code} — {selectedCenter.name}</span>
                </p>
                <p className="text-[11px] text-emerald-800">
                  {formatThaiArea(selectedCenter.subdistrict, selectedCenter.district, selectedCenter.province, true)}
                  {selectedCenter.grade ? ` • ผลประเมิน ${selectedCenter.grade} (${selectedCenter.score})` : ' • นอกบัญชีคัดกรอง'}
                </p>
              </div>
              <button type="button" onClick={() => { setSelectedCenter(null); setForm((p) => ({ ...p, unit_code: '', certified_by_name: '' })); }} className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100">
                เปลี่ยนศูนย์
              </button>
            </div>
          )}

          {!selectedCenter && (
            <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              {loadingList ? (
                <p className="py-5 text-center text-xs text-slate-500">กำลังโหลดรายชื่อศูนย์...</p>
              ) : filteredCandidates.length === 0 ? (
                <p className="px-3 py-5 text-center text-xs text-slate-500">
                  {approvedTotal === 0 && !includeAll
                    ? `ยังไม่มีศูนย์ที่ได้รับอนุมัติสิทธิ์ในแท็บ 3 สำหรับปี ${targetYear} (สามารถติ๊กด้านล่างเพื่อเลือกจากศูนย์ทั้งหมด)`
                    : 'ไม่พบศูนย์ที่ตรงกับคำค้นหา'}
                </p>
              ) : (
                filteredCandidates.map((c) => (
                  <button
                    key={c.center_code}
                    type="button"
                    onClick={() => handleSelectCenter(c)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition hover:bg-blue-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900">
                        {c.center_code} <span className="font-normal text-slate-600">• {c.name}</span>
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {formatThaiArea(c.subdistrict, c.district, c.province, true)}
                        {c.chairman_name ? ` • ประธาน: ${c.chairman_name}` : ''}
                      </p>
                    </div>
                    {c.is_approved && c.grade && (
                      <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        {c.grade}
                      </span>
                    )}
                  </button>
                ))
              )}
            </div>
          )}

          <label className="flex items-center gap-2 pt-0.5 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={includeAll} onChange={(e) => setIncludeAll(e.target.checked)} className="h-4 w-4 rounded" />
            <span>แสดงศูนย์ที่ขึ้นทะเบียนทั้งหมด (กรณีรับเอกสารพิเศษนอกบัญชีคัดกรองแท็บ 3)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="ps-ch" className="block text-xs font-bold text-slate-700">ช่องทางการส่งเอกสาร</label>
            <select id="ps-ch" value={form.submission_channel} onChange={(e) => setForm((p) => ({ ...p, submission_channel: e.target.value as 'postal' | 'walkin' }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base">
              <option value="postal">ส่งทางไปรษณีย์ (ข้อ 3.3)</option>
              <option value="walkin">ยื่นด้วยตนเอง ณ กรมฯ (ข้อ 3.2)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="ps-date" className="block text-xs font-bold text-slate-700">วันที่รับเอกสาร / ประทับตราไปรษณีย์</label>
            <input id="ps-date" type="date" value={form.postal_received_date} onChange={(e) => setForm((p) => ({ ...p, postal_received_date: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="ps-track" className="block text-xs font-bold text-slate-700">เลขพัสดุ / เลขรับหนังสือ</label>
            <input id="ps-track" type="text" placeholder="เช่น ED123456789TH หรือ เลขรับ 452/2570" value={form.postal_tracking_no} onChange={(e) => setForm((p) => ({ ...p, postal_tracking_no: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="ps-sc" className="block text-xs font-bold text-slate-700">คะแนนประเมินตนเองรวมตามรูปเล่ม (เต็ม 100)</label>
            <input id="ps-sc" type="number" min={0} max={100} step="0.5" value={form.total_score} onFocus={(e) => e.target.select()} onChange={(e) => setForm((p) => ({ ...p, total_score: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base font-bold" />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="ps-cert" className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <UserCheck className="h-3.5 w-3.5 text-blue-600" />
            <span>ชื่อประธานคณะทำงานผู้ลงนาม (ข้อ 2.1) <span className="text-red-600">*</span></span>
          </label>
          <input id="ps-cert" type="text" required placeholder="ระบบดึงชื่อประธานอัตโนมัติเมื่อเลือกศูนย์ (แก้ไขได้)" value={form.certified_by_name} onChange={(e) => setForm((p) => ({ ...p, certified_by_name: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          {selectedCenter && (
            <p className="text-[11px] text-slate-500">
              {selectedCenter.chairman_name
                ? 'ดึงชื่อประธานคณะทำงานปัจจุบันจากทะเบียนศูนย์อัตโนมัติ (สามารถแก้ไขได้หากผู้รับมอบอำนาจลงนามแทน)'
                : 'ไม่พบรายชื่อประธานคณะทำงานในทะเบียน กรุณาระบุชื่อผู้ลงนามด้วยตนเอง'}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="ps-url" className="block text-xs font-bold text-slate-700">ลิงก์ไฟล์สแกนรูปเล่มเอกสาร (Google Drive — ตั้งค่าทุกคนที่มีลิงก์ดูได้)</label>
          <div className="flex gap-2">
            <input id="ps-url" type="url" placeholder="https://drive.google.com/..." value={form.postal_attachment_url} onChange={(e) => setForm((p) => ({ ...p, postal_attachment_url: e.target.value }))} className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
            {validAttachUrl && (
              <a href={form.postal_attachment_url.trim()} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">
                <span>เปิดไฟล์</span><ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <input type="checkbox" checked={form.previously_awarded} onChange={(e) => setForm((p) => ({ ...p, previously_awarded: e.target.checked }))} className="h-5 w-5 rounded" />
            <span>ศูนย์นี้เคยได้รับรางวัลองค์กรต้นแบบฯ มาก่อน (ข้อ 2.5)</span>
          </label>
          {form.previously_awarded && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input type="text" placeholder="ปีที่เคยได้ เช่น 2568" value={form.previous_award_year} onChange={(e) => setForm((p) => ({ ...p, previous_award_year: e.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-base" />
              <input type="text" placeholder="สรุปผลงานต่อยอดใหม่" value={form.continuation_note} onChange={(e) => setForm((p) => ({ ...p, continuation_note: e.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:col-span-2" />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving || !form.unit_code.trim()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            <span>บันทึกเข้าคิวตรวจประเมิน</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
