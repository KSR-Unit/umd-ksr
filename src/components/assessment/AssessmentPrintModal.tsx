'use client';

import React, { useState } from 'react';
import { X, Printer, MapPin } from 'lucide-react';
import { AWARD_CRITERIA_SECTIONS } from '@/config/awardCriteria';

const RECIPIENT_LINES = [
  'กองส่งเสริมการระงับข้อพิพาท กรมคุ้มครองสิทธิและเสรีภาพ',
  'อาคารกระทรวงยุติธรรม เลขที่ 404 ชั้น 5–6 ถนนแจ้งวัฒนะ',
  'แขวงทุ่งสองห้อง เขตหลักสี่ กรุงเทพมหานคร 10210',
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function AssessmentPrintModal({
  targetYear,
  onClose,
}: {
  targetYear: string | number;
  onClose: () => void;
}) {
  const [senderName, setSenderName] = useState('');
  const [senderAddress, setSenderAddress] = useState('');
  const [senderPhone, setSenderPhone] = useState('');

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;

    const sectionsHtml = AWARD_CRITERIA_SECTIONS.map(
      (sec) => `
      <div class="section">
        <h3>${escapeHtml(sec.title)} (${sec.maxPoints} คะแนน)</h3>
        ${sec.items
          .map(
            (item) => `
          <div class="item">
            <div class="item-head">
              <span><strong>${escapeHtml(item.id.replace('_', '.'))}</strong> ${escapeHtml(item.title)}</span>
              <span class="score-box">คะแนน: ______ / ${item.maxScore}</span>
            </div>
            <div class="lines">
              <div class="line-label">สรุปผลการดำเนินงาน:</div>
              <div class="write-line"></div>
              <div class="write-line"></div>
              <div class="line-label">เอกสารหลักฐานที่แนบ: ___________________________________________________________</div>
            </div>
          </div>`
          )
          .join('')}
      </div>`
    ).join('');

    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8" />
<title>ใบปะหน้าซองและแบบประเมินตนเององค์กรต้นแบบ ประจำปี ${targetYear}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: 'Sarabun', 'TH Sarabun New', sans-serif; color: #111; line-height: 1.5; margin: 0; }
  .envelope-page { page-break-after: always; min-height: 240mm; display: flex; flex-direction: column; justify-content: space-between; border: 1px dashed #94a3b8; padding: 18mm; box-sizing: border-box; }
  .sender-box { max-width: 65%; font-size: 15px; }
  .box-title { font-weight: bold; font-size: 16px; margin-bottom: 4px; text-decoration: underline; }
  .recipient-box { align-self: flex-end; width: 72%; margin-top: 40mm; border: 1.5px solid #1e293b; border-radius: 8px; padding: 16px 20px; font-size: 17px; }
  .note-footer { font-size: 13px; color: #475569; text-align: center; margin-top: 20mm; }
  .form-header { text-align: center; margin-bottom: 14px; border-bottom: 2px solid #111; padding-bottom: 8px; }
  .form-header h1 { font-size: 18px; margin: 0; }
  .form-header p { font-size: 14px; margin: 4px 0 0; }
  .section { margin-bottom: 14px; }
  .section h3 { font-size: 15px; background: #f1f5f9; padding: 5px 10px; border-left: 4px solid #1d4ed8; margin: 10px 0 8px; }
  .item { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin-bottom: 8px; page-break-inside: avoid; }
  .item-head { display: flex; justify-content: space-between; gap: 12px; font-size: 13.5px; }
  .score-box { white-space: nowrap; font-weight: bold; }
  .lines { margin-top: 6px; font-size: 12.5px; color: #334155; }
  .write-line { border-bottom: 1px dotted #94a3b8; height: 18px; margin-bottom: 4px; }
  .sign-box { margin-top: 18px; text-align: right; font-size: 14px; page-break-inside: avoid; }
</style>
</head>
<body>
  <div class="envelope-page">
    <div class="sender-box">
      <div class="box-title">ผู้ส่ง (ตามมาตรฐานไปรษณีย์ไทย)</div>
      <div><strong>${escapeHtml(senderName || '................................................................')}</strong></div>
      <div style="white-space: pre-line;">${escapeHtml(senderAddress || 'ที่อยู่: ..........................................................\n....................................................................')}</div>
      <div>โทร. ${escapeHtml(senderPhone || '........................................')}</div>
    </div>
    <div class="recipient-box">
      <div class="box-title">ผู้รับ</div>
      ${RECIPIENT_LINES.map((l) => `<div>${escapeHtml(l)}</div>`).join('')}
      <div style="margin-top: 8px; font-size: 14px; font-weight: bold;">(เอกสารสมัครประกวดองค์กรต้นแบบด้านสิทธิมนุษยชน ประจำปี ${targetYear})</div>
    </div>
    <div class="note-footer">กรุณาตัดตามรอยประเพื่อติดหน้าซองเอกสาร และแนบแบบประเมินตนเองฉบับนี้พร้อมเอกสารหลักฐานประกอบการพิจารณา</div>
  </div>

  <div class="form-header">
    <h1>แบบประเมินตนเององค์กรต้นแบบด้านสิทธิมนุษยชน ประจำปี ${targetYear}</h1>
    <p>ชื่อศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน: ______________________________________________________</p>
  </div>
  ${sectionsHtml}
  <div class="sign-box">
    <div>ลงชื่อ ______________________________________ ผู้รับรองข้อมูล</div>
    <div style="margin-top: 4px;">( ______________________________________ )</div>
    <div style="margin-top: 4px;">ตำแหน่ง ___________________________________ วันที่ ______/______/______</div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h3 className="text-lg font-bold text-slate-900">ยื่นเอกสารแบบรูปเล่ม (ไปรษณีย์)</h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="ปิดหน้าต่าง">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          <div>
            <label className="mb-1 block font-semibold text-slate-800">ชื่อผู้ส่ง / ชื่อศูนย์ไกล่เกลี่ยฯ</label>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="เช่น ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base focus:border-blue-500 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-800">ที่อยู่ผู้ส่ง (ตามมาตรฐานไปรษณีย์ไทย)</label>
            <textarea
              rows={2}
              value={senderAddress}
              onChange={(e) => setSenderAddress(e.target.value)}
              placeholder="เลขที่ หมู่ ซอย ถนน ตำบล/แขวง อำเภอ/เขต จังหวัด รหัสไปรษณีย์"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base focus:border-blue-500 focus:outline-hidden"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-800">เบอร์โทรศัพท์ติดต่อ</label>
            <input
              type="tel"
              inputMode="tel"
              maxLength={10}
              pattern="0[0-9]{9}"
              value={senderPhone}
              onChange={(e) => setSenderPhone(e.target.value)}
              placeholder="เช่น 0812345678"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base focus:border-blue-500 focus:outline-hidden"
            />
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5">
            <div className="mb-1 flex items-center gap-1.5 font-bold text-blue-900">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>ที่อยู่ผู้รับ (กำหนดอัตโนมัติ)</span>
            </div>
            {RECIPIENT_LINES.map((line) => (
              <p key={line} className="text-xs text-blue-950">{line}</p>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 rounded-b-2xl">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">
            ยกเลิก
          </button>
          <button type="button" onClick={handlePrint} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700">
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>พิมพ์ที่อยู่ & แบบประเมินตนเอง (16 ข้อ)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
