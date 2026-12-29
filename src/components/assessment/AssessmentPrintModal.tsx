'use client';

import React, { useState } from 'react';
import { X, Printer, MapPin } from 'lucide-react';
import { AWARD_CRITERIA_SECTIONS, type AwardCriteriaSection } from '@/config/awardCriteria';
import { formatThaiDate } from '@/utils/formatters';

const RECIPIENT_LINES = [
  'กรมคุ้มครองสิทธิและเสรีภาพ (กองส่งเสริมการระงับข้อพิพาท)',
  'เลขที่ 404 ถนนแจ้งวัฒนะ แขวงทุ่งสองห้อง เขตหลักสี่ กรุงเทพมหานคร 10210',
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
  endDate = '',
  criteriaSections = AWARD_CRITERIA_SECTIONS,
  defaultSenderName = '',
  defaultSenderAddress = '',
  defaultSenderPhone = '',
  onClose,
}: {
  targetYear: string | number;
  endDate?: string;
  criteriaSections?: AwardCriteriaSection[];
  defaultSenderName?: string;
  defaultSenderAddress?: string;
  defaultSenderPhone?: string;
  onClose: () => void;
}) {
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [senderAddress, setSenderAddress] = useState(defaultSenderAddress);
  const [senderPhone, setSenderPhone] = useState(defaultSenderPhone);
  const totalItems = criteriaSections.reduce((sum, sec) => sum + sec.items.length, 0);

  const handlePrint = () => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;

    const deadlineNote = endDate
      ? `กรุณาส่งเอกสารภายในวันที่ ${formatThaiDate(endDate, true)} (ยึดวันประทับตราไปรษณีย์เป็นสำคัญ)`
      : 'กรุณาตัดตามรอยประเพื่อติดหน้าซองเอกสาร และแนบแบบประเมินตนเองพร้อมหลักฐานประกอบการพิจารณา';

    const sectionsHtml = criteriaSections
      .map(
        (sec) => `
      <div class="section">
        <h3>${escapeHtml(sec.title)}</h3>
        ${sec.items
          .map(
            (item) => `
          <div class="item">
            <div class="item-head">
              <span><strong>${escapeHtml(item.title)}</strong></span>
              <span class="score-box">คะแนน: ______ / ${item.maxScore}</span>
            </div>
            ${
              item.rubric && item.rubric.length > 0
                ? `<ul class="rubric">${item.rubric.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>`
                : ''
            }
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
      )
      .join('');

    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="utf-8" />
<title>ใบปะหน้าซองและแบบประเมินตนเององค์กรต้นแบบ ประจำปี ${escapeHtml(String(targetYear))}</title>
<style>
  @page { size: A4; margin: 15mm; }
  body { font-family: 'Sarabun', 'TH Sarabun New', sans-serif; color: #111; line-height: 1.45; margin: 0; }
  .envelope-page { page-break-after: always; min-height: 240mm; display: flex; flex-direction: column; justify-content: space-between; border: 1px dashed #94a3b8; padding: 18mm; box-sizing: border-box; }
  .sender-box { max-width: 68%; font-size: 15px; }
  .box-title { font-weight: bold; font-size: 16px; margin-bottom: 4px; text-decoration: underline; }
  .recipient-box { align-self: flex-end; width: 76%; margin-top: 38mm; border: 1.5px solid #1e293b; border-radius: 8px; padding: 16px 20px; font-size: 16px; }
  .note-footer { font-size: 13px; color: #475569; text-align: center; margin-top: 18mm; }
  .form-header { text-align: center; margin-bottom: 12px; border-bottom: 2px solid #111; padding-bottom: 8px; }
  .form-header h1 { font-size: 18px; margin: 0; }
  .form-header p { font-size: 14px; margin: 4px 0 0; }
  .section { margin-bottom: 12px; }
  .section h3 { font-size: 14.5px; background: #f1f5f9; padding: 5px 10px; border-left: 4px solid #1d4ed8; margin: 10px 0 6px; }
  .item { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin-bottom: 8px; page-break-inside: avoid; }
  .item-head { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; }
  .score-box { white-space: nowrap; font-weight: bold; }
  .rubric { margin: 4px 0 0; padding-left: 18px; font-size: 11.5px; color: #334155; }
  .lines { margin-top: 6px; font-size: 12px; color: #334155; }
  .write-line { border-bottom: 1px dotted #94a3b8; height: 17px; margin-bottom: 4px; }
  .decl-box { border: 1px solid #94a3b8; border-radius: 6px; padding: 10px 12px; margin-top: 14px; font-size: 12.5px; page-break-inside: avoid; }
  .sign-box { margin-top: 18px; text-align: right; font-size: 14px; page-break-inside: avoid; }
</style>
</head>
<body>
  <div class="envelope-page">
    <div class="sender-box">
      <div class="box-title">ผู้ส่ง</div>
      <div><strong>${escapeHtml(senderName || '................................................................')}</strong></div>
      <div style="white-space: pre-line;">${escapeHtml(senderAddress || 'ที่อยู่: ..........................................................\n....................................................................')}</div>
      <div>โทร. ${escapeHtml(senderPhone || '........................................')}</div>
    </div>
    <div class="recipient-box">
      <div class="box-title">ผู้รับ</div>
      ${RECIPIENT_LINES.map((l) => `<div>${escapeHtml(l)}</div>`).join('')}
      <div style="margin-top: 8px; font-size: 14px; font-weight: bold;">(เอกสารสมัครรางวัลองค์กรต้นแบบด้านสิทธิมนุษยชน ประจำปี ${escapeHtml(String(targetYear))})</div>
    </div>
    <div class="note-footer">${escapeHtml(deadlineNote)}</div>
  </div>

  <div class="form-header">
    <h1>แบบประเมินตนเององค์กรต้นแบบด้านสิทธิมนุษยชน ประจำปี ${escapeHtml(String(targetYear))}</h1>
    <p>ชื่อศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน: ${escapeHtml(senderName || '______________________________________________________')}</p>
  </div>
  ${sectionsHtml}
  <div class="decl-box">
    <div><strong>คำรับรองและการให้ความยินยอม (ตามหลักเกณฑ์ข้อ 2.1 – 2.6)</strong></div>
    <div style="margin-top: 4px;">[ ] ไม่เคยได้รับรางวัลมาก่อน &nbsp;&nbsp; [ ] เคยได้รับรางวัลปี พ.ศ. ________ (แนบสรุปผลงานพัฒนาต่อยอดใหม่ไม่ซ้ำเดิม)</div>
    <div style="margin-top: 4px;">[ ] ยินยอมให้เปิดเผยรายชื่อต่อสาธารณะ (ข้อ 2.2) &nbsp; [ ] พร้อมรับการตรวจผลงานเชิงประจักษ์ Online/Onsite (ข้อ 2.4) &nbsp; [ ] พร้อมเป็นศูนย์การเรียนรู้เมื่อได้ระดับดีเด่น (ข้อ 2.6)</div>
  </div>
  <div class="sign-box">
    <div>ขอรับรองว่าข้อมูลและเอกสารหลักฐานทั้งหมดเป็นความจริงทุกประการ</div>
    <div style="margin-top: 14px;">ลงชื่อ ______________________________________ ผู้รับรองข้อมูล</div>
    <div style="margin-top: 4px;">( ______________________________________ )</div>
    <div style="margin-top: 4px;">ประธานคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</div>
    <div style="margin-top: 4px;">วันที่ ______ / ______________ / ____________</div>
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
          <h3 className="text-lg font-bold text-slate-900">ยื่นเอกสารแบบรูปเล่มทางไปรษณีย์</h3>
          <button type="button" onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="ปิดหน้าต่าง">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm">
          <div>
            <label htmlFor="print-sender-name" className="mb-1 block font-semibold text-slate-800">ชื่อผู้ส่ง / ชื่อศูนย์ไกล่เกลี่ยฯ</label>
            <input id="print-sender-name" type="text" value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="เช่น ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน..." className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base focus:border-blue-500 focus:outline-hidden" />
          </div>
          <div>
            <label htmlFor="print-sender-addr" className="mb-1 block font-semibold text-slate-800">ที่อยู่ผู้ส่ง</label>
            <textarea id="print-sender-addr" rows={2} value={senderAddress} onChange={(e) => setSenderAddress(e.target.value)} placeholder="เลขที่ หมู่ ซอย ถนน ตำบล/แขวง อำเภอ/เขต จังหวัด รหัสไปรษณีย์" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base focus:border-blue-500 focus:outline-hidden" />
          </div>
          <div>
            <label htmlFor="print-sender-phone" className="mb-1 block font-semibold text-slate-800">เบอร์โทรศัพท์ติดต่อ</label>
            <input id="print-sender-phone" type="tel" inputMode="tel" maxLength={10} pattern="0[0-9]{9}" value={senderPhone} onChange={(e) => setSenderPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="เช่น 0812345678" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base focus:border-blue-500 focus:outline-hidden" />
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5">
            <div className="mb-1 flex items-center gap-1.5 font-bold text-blue-900">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>ที่อยู่ผู้รับตามประกาศทางการ</span>
            </div>
            {RECIPIENT_LINES.map((line) => (
              <p key={line} className="text-xs text-blue-950">{line}</p>
            ))}
            {endDate && (
              <p className="mt-1 text-[11px] font-semibold text-blue-800">
                ส่งภายในวันที่ {formatThaiDate(endDate, true)} (ยึดวันประทับตราไปรษณีย์เป็นสำคัญ)
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 rounded-b-2xl border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">ยกเลิก</button>
          <button type="button" onClick={handlePrint} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700">
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>พิมพ์ใบปะหน้า & แบบประเมิน ({totalItems} ข้อ)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
