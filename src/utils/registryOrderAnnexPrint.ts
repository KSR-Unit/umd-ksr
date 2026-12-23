import { supabase } from '@/lib/supabase';
import type { MasterCenter } from '@/types/staffCenters';
import { formatThaiArea } from '@/utils/formatThaiArea';

function escapeHtml(val?: string | null): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCenterAddress(c: MasterCenter): string {
  const parts = [
    c.address_no ? `เลขที่ ${c.address_no}` : '',
    c.moo ? `หมู่ ${c.moo}` : '',
    c.village_or_building || '',
    c.road_soi || '',
    formatThaiArea(c.subdistrict, c.district, c.province),
    c.postcode || '',
  ].filter(Boolean);
  return parts.join(' ') || '-';
}

/**
 * สร้างหน้าต่างพิมพ์ร่างบัญชีแนบท้ายคำสั่งจัดตั้งศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน (A4 แนวนอน / บันทึกเป็น PDF)
 */
export async function openDraftOrderAnnexPrint(centers: MasterCenter[], orderTitle?: string) {
  if (centers.length === 0) return;

  const centerIds = centers.map((c) => c.id);
  const { data: committees } = await supabase
    .from('mediation_center_committees')
    .select('center_id, title, first_name, last_name, committee_role, term_status')
    .in('center_id', centerIds)
    .neq('term_status', 'deleted')
    .neq('term_status', 'expired');

  const commByCenter = new Map<string, { president: string; activeCount: number }>();
  for (const row of committees || []) {
    const cid = row.center_id as string;
    if (!cid) continue;
    const entry = commByCenter.get(cid) || { president: '-', activeCount: 0 };
    const role = String(row.committee_role || '');
    if (!role.includes('ที่ปรึกษา') && !role.includes('หมดวาระ')) {
      entry.activeCount += 1;
    }
    if (role.includes('ประธาน') && !role.includes('รองประธาน') && !role.includes('ที่ปรึกษา')) {
      entry.president = `${row.title || ''}${row.first_name || ''} ${row.last_name || ''}`.trim() || '-';
    }
    commByCenter.set(cid, entry);
  }

  const todayThai = new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'long',
    timeZone: 'Asia/Bangkok',
  }).format(new Date());

  const rowsHtml = centers
    .map((c, idx) => {
      const info = commByCenter.get(c.id) || { president: '-', activeCount: 0 };
      return `
        <tr>
          <td class="center">${idx + 1}</td>
          <td class="nowrap">${escapeHtml(c.center_code)}</td>
          <td>${escapeHtml(c.name)}</td>
          <td>${escapeHtml(formatCenterAddress(c))}</td>
          <td>${escapeHtml(info.president)}</td>
          <td class="center">${info.activeCount.toLocaleString('th-TH')} คน</td>
          <td class="nowrap">${escapeHtml(c.phone || '-')}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>ร่างบัญชีแนบท้ายคำสั่งจัดตั้งศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</title>
  <style>
    @page { size: A4 landscape; margin: 14mm 14mm; }
    body { font-family: 'TH SarabunPSK', 'Sarabun', sans-serif; font-size: 14pt; color: #111; line-height: 1.35; }
    .header { text-align: center; margin-bottom: 12px; }
    .header h1 { margin: 0; font-size: 17pt; font-weight: bold; }
    .header p { margin: 2px 0 0; font-size: 14pt; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #333; padding: 5px 7px; vertical-align: top; }
    th { background: #f1f5f9; font-weight: bold; text-align: center; }
    .center { text-align: center; }
    .nowrap { white-space: nowrap; }
    .footer { margin-top: 18px; display: flex; justify-content: space-between; align-items: flex-end; font-size: 13pt; }
    .sign { text-align: center; min-width: 280px; }
    .no-print { text-align: right; margin-bottom: 10px; }
    .no-print button { font-family: inherit; font-size: 13pt; padding: 6px 14px; cursor: pointer; background: #1d4ed8; color: #fff; border: 0; border-radius: 6px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button>
  </div>
  <div class="header">
    <h1>ร่างบัญชีแนบท้ายคำสั่งจัดตั้งศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</h1>
    <p>${escapeHtml(orderTitle || 'กลุ่มงานสนับสนุนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน กองส่งเสริมการระงับข้อพิพาท กรมคุ้มครองสิทธิและเสรีภาพ')}</p>
    <p>จำนวนทั้งสิ้น ${centers.length.toLocaleString('th-TH')} ศูนย์ • ข้อมูล ณ วันที่ ${escapeHtml(todayThai)}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:45px;">ลำดับ</th>
        <th style="width:125px;">รหัสศูนย์</th>
        <th style="width:200px;">ชื่อศูนย์ไกล่เกลี่ยฯ</th>
        <th>สถานที่ตั้ง</th>
        <th style="width:165px;">ประธานคณะทำงาน</th>
        <th style="width:80px;">คณะทำงาน</th>
        <th style="width:100px;">โทรศัพท์</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="footer">
    <div>จัดพิมพ์จากระบบทะเบียนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน (UMD)</div>
    <div class="sign">
      <div>ลงชื่อ ............................................................ ผู้เสนอ</div>
      <div style="margin-top:4px;">( ............................................................ )</div>
      <div>ตำแหน่ง ............................................................</div>
    </div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=1100,height=780');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
