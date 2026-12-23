import { supabase } from '@/lib/supabase';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import type { MasterCenter, PendingAmendmentData } from '@/types/staffCenters';
import {
  escapeHtml,
  formatOfficialCenterTitle,
  formatOfficialThaiDate,
  sortCommitteesForOfficialOrder,
  toThaiDigits,
} from './registrarDocFormatters';

export interface AmendmentPrintOpts {
  batchNo?: string;
  orderNo?: string;
  orderYear?: string;
  signedDateIso?: string;
}

/**
 * พิมพ์ร่างคำสั่งนายทะเบียน เรื่อง แก้ไขเปลี่ยนแปลงคณะทำงานบริหารประจำศูนย์ฯ + บัญชีแนบท้ายรวมหลายศูนย์
 */
export async function openBatchAmendmentOrderPrint(centers: MasterCenter[], opts: AmendmentPrintOpts = {}) {
  if (centers.length === 0) return;
  const cfg = await fetchRegistrySettings();
  const centerIds = centers.map((c) => c.id);

  const { data: committees } = await supabase
    .from('mediation_center_committees')
    .select('id, center_id, title, first_name, last_name, committee_role, term_status')
    .in('center_id', centerIds)
    .neq('term_status', 'deleted');

  const byCenter = new Map<string, any[]>();
  for (const row of committees || []) {
    const cid = String(row.center_id || '');
    if (!cid) continue;
    const arr = byCenter.get(cid) || [];
    arr.push(row);
    byCenter.set(cid, arr);
  }

  const beYear = opts.orderYear || String(new Date().getFullYear() + 543);
  const orderNoTxt = opts.orderNo?.trim() ? `${opts.orderNo.trim()}/${beYear}` : `..../${beYear}`;
  const batchLine = opts.batchNo?.trim() ? `<br/>ครั้งที่ ${escapeHtml(opts.batchNo.trim())}` : '';
  const dateTxt = formatOfficialThaiDate(opts.signedDateIso);

  const annexRows = centers
    .map((c, idx) => {
      const staged = (c.pending_amendment_data || { changes: [], new_members: [], reason: '' }) as PendingAmendmentData;
      const chMap = new Map((staged.changes || []).map((ch) => [ch.id, ch]));
      const curList = byCenter.get(c.id) || [];

      const changeBullets: string[] = [];
      for (const ch of staged.changes || []) {
        if (ch.term_status === 'expired') {
          changeBullets.push(`• ให้พ้นจากตำแหน่ง: ${escapeHtml(ch.full_name)} (เดิม ${escapeHtml(ch.orig_role)})`);
        } else {
          changeBullets.push(`• ปรับตำแหน่ง: ${escapeHtml(ch.full_name)} เป็น ${escapeHtml(ch.committee_role)}`);
        }
      }
      for (const nm of staged.new_members || []) {
        changeBullets.push(`• แต่งตั้งใหม่: ${escapeHtml(`${nm.title || ''}${nm.first_name} ${nm.last_name}`.trim())} เป็น ${escapeHtml(nm.committee_role)}`);
      }

      const resultingPool = [
        ...curList.map((m) => {
          const ch = chMap.get(m.id);
          return {
            title: m.title,
            first_name: m.first_name,
            last_name: m.last_name,
            committee_role: ch ? ch.committee_role : m.committee_role,
            term_status: ch ? ch.term_status : m.term_status,
          };
        }),
        ...(staged.new_members || []).map((nm) => ({
          title: nm.title,
          first_name: nm.first_name,
          last_name: nm.last_name,
          committee_role: nm.committee_role,
          term_status: 'active',
        })),
      ];

      const sortedRoster = sortCommitteesForOfficialOrder(resultingPool);
      const rosterHtml = sortedRoster
        .map(
          (m, i) =>
            `<div style="display:flex;justify-content:space-between;gap:10px;"><span>${i + 1} ${escapeHtml(m.fullName)}</span><span style="min-width:170px;">${escapeHtml(m.officialRole)}</span></div>`
        )
        .join('');

      return `
        <tr>
          <td style="text-align:center;width:8%;">${idx + 1}</td>
          <td style="text-align:center;width:17%;">${escapeHtml(c.province)}</td>
          <td>
            <div style="font-weight:bold;margin-bottom:4px;">${escapeHtml(formatOfficialCenterTitle(c))} (${escapeHtml(c.center_code)})</div>
            ${changeBullets.length > 0 ? `<div style="background:#f8fafc;border:1px dashed #64748b;padding:5px 8px;margin-bottom:6px;font-size:14pt;"><strong>สาระการแก้ไข${staged.reason ? ` (${escapeHtml(staged.reason)})` : ''}:</strong><br/>${changeBullets.join('<br/>')}</div>` : ''}
            <div style="font-weight:bold;margin-bottom:2px;">รายชื่อคณะทำงานบริหารประจำศูนย์ฯ (หลังแก้ไข):</div>
            ${rosterHtml}
          </td>
        </tr>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8" />
    <title>${escapeHtml(toThaiDigits(`คำสั่งแก้ไขคณะทำงาน ที่ ${orderNoTxt}`))}</title>
    <style>
      @page { size: A4 portrait; margin: 20mm 18mm 20mm 22mm; }
      body { font-family: 'TH SarabunPSK', 'Sarabun', sans-serif; font-size: 16pt; color: #000; line-height: 1.42; margin: 0; }
      .toolbar { position: sticky; top: 0; display: flex; gap: 8px; justify-content: flex-end; align-items: center; background: #0f172a; color: #fff; padding: 10px 16px; font-family: system-ui, sans-serif; font-size: 13px; }
      .toolbar button { font-weight: 700; padding: 7px 14px; border-radius: 8px; border: 0; cursor: pointer; }
      .page { max-width: 175mm; margin: 14px auto; }
      .page-break { page-break-before: always; break-before: page; }
      .indent { text-indent: 2.2cm; text-align: justify; margin: 6px 0; }
      table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 15pt; }
      th, td { border: 1px solid #000; padding: 6px 8px; vertical-align: top; }
      .sign-block { margin-top: 24px; margin-left: 42%; text-align: center; }
      @media print { .toolbar { display: none !important; } .page { max-width: none; margin: 0; } }
    </style></head><body>
    <div class="toolbar">
      <span style="margin-right:auto;font-weight:700;">ร่างคำสั่งแก้ไขคณะทำงานรวม (${centers.length} ศูนย์)</span>
      <button id="digit-btn" type="button" style="background:#334155;color:#fff;" onclick="toggleDigits()">สลับเป็นเลขอารบิก (0-9)</button>
      <button type="button" style="background:#2563eb;color:#fff;" onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button>
    </div>
    <div id="doc-root">
      <div class="page">
        <div style="text-align:center;height:24mm;"></div>
        <div style="text-align:center;font-weight:bold;font-size:17pt;line-height:1.35;">
          คำสั่งนายทะเบียน<br/>ที่ ${escapeHtml(orderNoTxt)}<br/>
          เรื่อง แก้ไขเปลี่ยนแปลงคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน${batchLine}
        </div>
        <div style="text-align:center;margin:4px 0 10px;">--------------------------------------</div>
        <p class="indent">ตามที่นายทะเบียนได้มีคำสั่งแต่งตั้งคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน เพื่อดำเนินงานเกี่ยวกับการไกล่เกลี่ยข้อพิพาทภาคประชาชน ตามพระราชบัญญัติการไกล่เกลี่ยข้อพิพาท พ.ศ. 2562 ไปแล้ว นั้น เนื่องจากคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนบางส่วนได้ขอลาออก พ้นจากตำแหน่ง หรือขอปรับเปลี่ยนตำแหน่ง เพื่อให้การบริหารจัดการศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนเป็นไปอย่างต่อเนื่องและมีประสิทธิภาพ</p>
        <p class="indent">อาศัยอำนาจตามความในข้อ 5 ข้อ 13 ข้อ 14 ข้อ 15 และข้อ 16 แห่งระเบียบกรมคุ้มครองสิทธิและเสรีภาพ ว่าด้วยการไกล่เกลี่ยข้อพิพาทของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน พ.ศ. 2562 และที่แก้ไขเพิ่มเติม จึงให้แก้ไขเปลี่ยนแปลงและแต่งตั้งคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน จำนวน ${centers.length} ศูนย์ ตามบัญชีแนบท้าย โดยให้ผู้ซึ่งได้รับแต่งตั้งแทนอยู่ในตำแหน่งเท่ากับวาระที่เหลืออยู่ของผู้ซึ่งตนแทน</p>
        <p style="text-align:center;margin-top:14px;">สั่ง ณ วันที่ ${escapeHtml(dateTxt)}</p>
        <div class="sign-block">
          <div style="height:34px;"></div>
          <div>(${escapeHtml(cfg.registrar_name)})</div>
          ${cfg.registrar_position_1 ? `<div>${escapeHtml(cfg.registrar_position_1)}</div>` : ''}
          ${cfg.registrar_position_2 ? `<div>${escapeHtml(cfg.registrar_position_2)}</div>` : ''}
          <div>นายทะเบียน</div>
        </div>
      </div>
      <div class="page page-break">
        <div style="font-weight:bold;">บัญชีแนบท้าย คำสั่งนายทะเบียน ที่ ${escapeHtml(orderNoTxt)} ลงวันที่ ${escapeHtml(dateTxt)}</div>
        <table>
          <thead><tr><th>ลำดับ</th><th>จังหวัด</th><th>รายละเอียดและคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</th></tr></thead>
          <tbody>${annexRows}</tbody>
        </table>
      </div>
    </div>
    <script>
      let useThai = true;
      const th = ['๐','๑','๒','๓','๔','๕','๖','๗','๘','๙'];
      function applyDigits(toTh) {
        const w = document.createTreeWalker(document.getElementById('doc-root'), NodeFilter.SHOW_TEXT);
        let n; while ((n = w.nextNode())) { n.nodeValue = toTh ? n.nodeValue.replace(/\\d/g, d => th[Number(d)]) : n.nodeValue.replace(/[๐-๙]/g, d => String(th.indexOf(d))); }
      }
      function toggleDigits() { useThai = !useThai; applyDigits(useThai); document.getElementById('digit-btn').textContent = useThai ? 'สลับเป็นเลขอารบิก (0-9)' : 'สลับเป็นเลขไทย (๐-๙)'; }
      window.addEventListener('DOMContentLoaded', () => applyDigits(true));
    </script>
  </body></html>`;

  const win = window.open('', '_blank', 'width=1020,height=840');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
