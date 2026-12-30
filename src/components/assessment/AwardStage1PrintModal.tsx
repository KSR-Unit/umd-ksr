'use client';

import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { ModalDialog } from '@/components/ui/ModalDialog';
import type { AwardCriteriaSection } from '@/config/awardCriteria';
import type { StaffScreeningEntry, Stage1ResolutionEntry } from '@/types/awardStage1';
import { formatThaiDate } from '@/utils/formatters';

function esc(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '-';
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

export function AwardStage1PrintModal({
  submission,
  criteriaSections,
  passScore,
  onClose,
}: {
  submission: any;
  criteriaSections: AwardCriteriaSection[];
  passScore: number;
  onClose: () => void;
}) {
  const isResolved = submission?.stage1_resolution_status === 'resolved';
  const [includeResolution, setIncludeResolution] = useState(isResolved);
  const [hideStaffScore, setHideStaffScore] = useState(false);

  const centerName = submission?.app_user_profiles?.name || submission?.center_name || submission?.unit_code || '-';
  const staffMap = (submission?.staff_screening as Record<string, StaffScreeningEntry>) || {};
  const resMap = (submission?.stage1_resolution as Record<string, Stage1ResolutionEntry>) || {};
  const centerCriteria = (submission?.criteria as Record<string, any>) || {};
  const maxTotal = criteriaSections.reduce((s, sec) => s + sec.items.reduce((a, b) => a + b.maxScore, 0), 0);

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=1100,height=780');
    if (!win) return;

    const rowsHtml = criteriaSections
      .map((sec) => {
        const secHead = `<tr class="sec-row"><td colspan="5"><strong>${esc(sec.title)}</strong></td></tr>`;
        const itemRows = sec.items
          .map((it) => {
            const c = centerCriteria[it.id] || {};
            const st = staffMap[it.id];
            const rs = resMap[it.id];
            const rubricsPassed = (st?.passed_rubrics || [])
              .map((idx) => (it.rubric?.[idx] ? `✓ ${esc(it.rubric[idx])}` : ''))
              .filter(Boolean)
              .join('<br/>');
            const staffCell = hideStaffScore
              ? `<div class="muted">(ซ่อนคะแนนตามการตั้งค่า)</div><div>${esc(st?.evidence_note || '-')}</div>`
              : `<div><strong>${fmt(st?.score)} / ${it.maxScore}</strong></div>${rubricsPassed ? `<div class="rubric">${rubricsPassed}</div>` : ''}<div>${esc(st?.evidence_note || '-')}</div>`;
            const resCell = includeResolution
              ? `<div><strong>${fmt(rs?.score)} / ${it.maxScore}</strong></div><div class="muted">${rs?.decision === 'voted' ? 'ลงมติคะแนน' : rs?.decision === 'adjusted' ? 'ปรับคะแนน' : 'เห็นชอบตามเจ้าหน้าที่'}${rs?.vote_summary ? ` (${esc(rs.vote_summary)})` : ''}</div><div>${esc(rs?.resolution_note || '')}</div>`
              : `<div class="blank-line">คะแนน: ______ / ${it.maxScore}</div><div class="blank-line">หมายเหตุ: ___________________</div>`;
            return `<tr>
              <td class="col-title"><strong>${esc(it.title)}</strong><div class="muted">เต็ม ${it.maxScore} คะแนน</div></td>
              <td class="col-score"><strong>${fmt(c.score)}</strong></td>
              <td class="col-desc">${esc(c.desc || c.summary || '-')}${c.file_url ? '<div class="muted">[มีหลักฐานแนบในระบบ]</div>' : '<div class="warn">[ไม่มีลิงก์หลักฐาน]</div>'}</td>
              <td class="col-staff">${staffCell}</td>
              <td class="col-res">${resCell}</td>
            </tr>`;
          })
          .join('');
        return secHead + itemRows;
      })
      .join('');

    const meetingInfo =
      submission.stage1_meeting_no || submission.stage1_meeting_date
        ? `การประชุมครั้งที่ ${esc(submission.stage1_meeting_no || '-')} วันที่ ${submission.stage1_meeting_date ? esc(formatThaiDate(submission.stage1_meeting_date, true)) : '-'}`
        : 'เอกสารประกอบการพิจารณาคณะอนุกรรมการ (ขั้นที่ 1 เกณฑ์เอกสาร)';

    const html = `<!doctype html><html lang="th"><head><meta charset="utf-8" /><title>ตารางเปรียบเทียบขั้นที่ 1 - ${esc(submission.unit_code)}</title>
      <style>
        @page { size: A4 landscape; margin: 12mm; }
        body { font-family: 'Sarabun', 'TH Sarabun New', sans-serif; font-size: 12px; color: #0f172a; margin: 0; }
        h1 { font-size: 16px; margin: 0 0 4px; }
        .meta { font-size: 12px; color: #334155; margin-bottom: 10px; line-height: 1.5; }
        .summary { display: flex; gap: 12px; margin-bottom: 10px; }
        .box { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        th, td { border: 1px solid #94a3b8; padding: 5px 6px; vertical-align: top; word-wrap: break-word; }
        th { background: #f1f5f9; font-weight: 700; text-align: left; }
        .sec-row td { background: #e2e8f0; }
        .col-title { width: 22%; } .col-score { width: 7%; text-align: center; } .col-desc { width: 23%; } .col-staff { width: 25%; } .col-res { width: 23%; }
        .rubric { font-size: 11px; color: #166534; margin: 2px 0; }
        .muted { font-size: 11px; color: #475569; }
        .warn { font-size: 11px; color: #b91c1c; }
        .blank-line { margin-top: 6px; color: #475569; }
        .sign { margin-top: 16px; display: flex; justify-content: space-between; gap: 24px; }
        .sign-box { flex: 1; text-align: center; }
      </style></head><body>
      <h1>ตารางเปรียบเทียบผลประเมินขั้นที่ 1 (เกณฑ์เอกสาร) รอบปี ${esc(submission.year)}</h1>
      <div class="meta"><strong>ศูนย์:</strong> [${esc(submission.unit_code)}] ${esc(centerName)} • ${meetingInfo}</div>
      <div class="summary">
        <div class="box">ศูนย์ประเมินตนเอง: <strong>${fmt(submission.total_score)} / ${maxTotal}</strong></div>
        <div class="box">เจ้าหน้าที่กลั่นกรอง: <strong>${hideStaffScore ? '(ซ่อนคะแนน)' : `${fmt(submission.staff_screened_score)} / ${maxTotal}`}</strong> (${esc(submission.staff_screened_by_name || '-')})</div>
        <div class="box">มติคณะอนุกรรมการ: <strong>${includeResolution ? `${fmt(submission.stage1_avg_score)} / ${maxTotal} (${submission.stage1_passed ? `ผ่านเกณฑ์ ${passScore}+` : 'ไม่ผ่านเกณฑ์'})` : 'รอลงมติในที่ประชุม'}</strong></div>
      </div>
      <table>
        <thead><tr>
          <th class="col-title">ตัวชี้วัด</th><th class="col-score">ศูนย์</th><th class="col-desc">คำอธิบาย / หลักฐานของศูนย์</th>
          <th class="col-staff">เจ้าหน้าที่กลั่นกรอง (เกณฑ์ &amp; เหตุผล)</th><th class="col-res">มติคณะอนุกรรมการ</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      ${submission.staff_screening_summary ? `<p><strong>ข้อสังเกตภาพรวมเจ้าหน้าที่:</strong> ${esc(submission.staff_screening_summary)}</p>` : ''}
      ${includeResolution && submission.stage1_meeting_note ? `<p><strong>บันทึกมติที่ประชุม:</strong> ${esc(submission.stage1_meeting_note)}</p>` : ''}
      <div class="sign">
        <div class="sign-box"><br/>ลงชื่อ ___________________________<br/>(${esc(submission.staff_screened_by_name || 'เจ้าหน้าที่ผู้กลั่นกรอง')})<br/>เจ้าหน้าที่กลั่นกรองเบื้องต้น</div>
        <div class="sign-box"><br/>ลงชื่อ ___________________________<br/>(ประธานคณะอนุกรรมการ / ผู้บันทึกรับรองมติ)<br/>วันที่ ___________________________</div>
      </div>
      <script>window.onload = () => { window.print(); };</script></body></html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <ModalDialog open onClose={onClose} title={`พิมพ์รายงานเปรียบเทียบขั้นที่ 1: ${submission.unit_code}`} maxWidthClass="max-w-lg">
      <div className="space-y-4 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 leading-relaxed text-slate-700">
          <p className="text-sm font-bold text-slate-900">[{submission.unit_code}] {centerName}</p>
          <p className="mt-1">ศูนย์ประเมินตนเอง: <strong>{fmt(submission.total_score)}/{maxTotal}</strong> • เจ้าหน้าที่กลั่นกรอง: <strong>{fmt(submission.staff_screened_score)}/{maxTotal}</strong> • มติขั้นที่ 1: <strong>{isResolved ? `${fmt(submission.stage1_avg_score)}/${maxTotal}` : 'รอลงมติ'}</strong></p>
        </div>

        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5">
          <label className="flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" checked={includeResolution} onChange={(e) => setIncludeResolution(e.target.checked)} className="mt-0.5 h-4 w-4 rounded" />
            <span>
              <strong className="block text-slate-900">แสดงผลมติคะแนนที่ประชุมในช่องขวาสุด</strong>
              <span className="text-slate-500">หากนำออก จะเว้นช่องว่างไว้สำหรับแจกกรรมการจดคะแนนและมติระหว่างประชุม</span>
            </span>
          </label>
          <label className="flex cursor-pointer items-start gap-2.5">
            <input type="checkbox" checked={hideStaffScore} onChange={(e) => setHideStaffScore(e.target.checked)} className="mt-0.5 h-4 w-4 rounded" />
            <span>
              <strong className="block text-slate-900">ซ่อนตัวเลขคะแนนเจ้าหน้าที่ (แสดงเฉพาะเหตุผลอ้างอิงหลักฐาน)</strong>
              <span className="text-slate-500">ป้องกันอคตินำร่องเพื่อให้กรรมการพิจารณาน้ำหนักหลักฐานอย่างอิสระ</span>
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700">ปิด</button>
          <button type="button" onClick={handlePrint} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700">
            <Printer className="h-4 w-4" /><span>เปิดหน้าพิมพ์ (A4 แนวนอน)</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
