import type { AnnualAssessmentSummary } from '@/types/staffCenters';
import { escapeHtml } from './registrarDocFormatters';

export function formatPercentClean(num: number, den: number): string {
  if (!den || den <= 0) return '0%';
  const pct = (num / den) * 100;
  return Number.isInteger(Number(pct.toFixed(2))) ? `${Math.round(pct)}%` : `${pct.toFixed(2)}%`;
}

export function openAnnualAssessmentSummaryPrint(
  summary: AnnualAssessmentSummary,
  fiscalYear: string,
  provinceFilter = ''
) {
  const todayThai = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeZone: 'Asia/Bangkok',
  }).format(new Date());

  const rowsHtml = summary.provinceBreakdown
    .map((r, idx) => {
      const pct = formatPercentClean(r.evaluated_count, r.registered_count);
      return `
        <tr>
          <td class="c">${idx + 1}</td>
          <td>${escapeHtml(r.province)}</td>
          <td class="r">${r.registered_count.toLocaleString('th-TH')}</td>
          <td class="r">${r.evaluated_count.toLocaleString('th-TH')}</td>
          <td class="r">${r.pending_count.toLocaleString('th-TH')}</td>
          <td class="r">${r.grade_a.toLocaleString('th-TH')}</td>
          <td class="r">${r.grade_b.toLocaleString('th-TH')}</td>
          <td class="r">${r.grade_c.toLocaleString('th-TH')}</td>
          <td class="r">${r.grade_d.toLocaleString('th-TH')}</td>
          <td class="r">${r.grade_e.toLocaleString('th-TH')}</td>
          <td class="r">${r.other_count.toLocaleString('th-TH')}</td>
          <td class="r">${pct}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8" />
    <title>สรุปผลการประเมินมาตรฐานศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ประจำปี ${escapeHtml(fiscalYear || 'ทุกปี')}</title>
    <style>
      @page { size: A4 landscape; margin: 14mm; }
      body { font-family: 'TH SarabunPSK', 'Sarabun', sans-serif; font-size: 14pt; color: #111; line-height: 1.35; margin: 0; }
      .no-print { text-align: right; padding: 10px 16px; background: #0f172a; }
      .no-print button { font-family: system-ui, sans-serif; font-size: 13px; font-weight: 700; padding: 7px 14px; border-radius: 8px; border: 0; background: #2563eb; color: #fff; cursor: pointer; }
      .wrap { padding: 8px 4px; }
      h1 { margin: 0; font-size: 18pt; text-align: center; }
      .sub { text-align: center; margin: 2px 0 10px; font-size: 14pt; }
      .kpis { display: flex; gap: 12px; justify-content: center; margin-bottom: 10px; font-size: 14pt; font-weight: bold; }
      table { width: 100%; border-collapse: collapse; font-size: 13.5pt; }
      th, td { border: 1px solid #333; padding: 4px 6px; }
      th { background: #f1f5f9; text-align: center; }
      .c { text-align: center; }
      .r { text-align: right; }
      @media print { .no-print { display: none !important; } }
    </style></head><body>
    <div class="no-print"><button onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button></div>
    <div class="wrap">
      <h1>สรุปผลการประเมินมาตรฐานศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ประจำปีงบประมาณ พ.ศ. ${escapeHtml(fiscalYear || 'ทุกปี')}</h1>
      <div class="sub">${escapeHtml(provinceFilter ? `เฉพาะพื้นที่: ${provinceFilter}` : 'ภาพรวมทั่วประเทศ')} • ข้อมูล ณ วันที่ ${escapeHtml(todayThai)}</div>
      <div class="kpis">
        <span>ศูนย์ขึ้นทะเบียนทั้งหมด: ${summary.registeredCenters.toLocaleString('th-TH')} ศูนย์</span> |
        <span>ประเมินแล้ว: ${summary.evaluatedActiveCenters.toLocaleString('th-TH')} ศูนย์ (${formatPercentClean(summary.evaluatedActiveCenters, summary.registeredCenters)})</span> |
        <span>รอประเมิน: ${summary.pendingActiveCenters.toLocaleString('th-TH')} ศูนย์</span> |
        <span>ผ่านเกณฑ์ (A–D): ${summary.passedCount.toLocaleString('th-TH')} แห่ง</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>ลำดับ</th>
            <th>จังหวัด</th>
            <th>ขึ้นทะเบียน</th>
            <th>ประเมินแล้ว</th>
            <th>รอประเมิน</th>
            <th>ระดับ A</th>
            <th>ระดับ B</th>
            <th>ระดับ C</th>
            <th>ระดับ D</th>
            <th>ระดับ E</th>
            <th>ไม่พร้อม</th>
            <th>ความคืบหน้า</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  </body></html>`;

  const win = window.open('', '_blank', 'width=1120,height=800');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
