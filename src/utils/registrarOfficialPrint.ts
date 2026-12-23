import { supabase } from '@/lib/supabase';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import type { MasterCenter } from '@/types/staffCenters';
import {
  deriveOwnerRefCode,
  escapeHtml,
  formatOfficialCenterTitle,
  formatOfficialLocationAddress,
  formatOfficialThaiDate,
  sortCommitteesForOfficialOrder,
  toThaiDigits,
} from './registrarDocFormatters';

export interface OfficialPrintOptions {
  batchNo?: string;
  orderNo?: string;
  orderYear?: string;
  signedDateIso?: string;
}

const SHARED_GOV_STYLE = `
  @page { size: A4 portrait; margin: 20mm 18mm 20mm 22mm; }
  body { font-family: 'TH SarabunPSK', 'Sarabun', sans-serif; font-size: 16pt; color: #000; line-height: 1.42; margin: 0; }
  .toolbar { position: sticky; top: 0; z-index: 20; display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; align-items: center; background: #0f172a; color: #fff; padding: 10px 16px; font-family: system-ui, sans-serif; font-size: 13px; }
  .toolbar button { font-family: inherit; font-size: 13px; font-weight: 700; padding: 7px 14px; border-radius: 8px; border: 0; cursor: pointer; }
  .btn-primary { background: #2563eb; color: #fff; }
  .btn-secondary { background: #334155; color: #fff; }
  .page { max-width: 175mm; margin: 14px auto; padding: 4px; }
  .page-break { page-break-before: always; break-before: page; }
  .garuda-box { text-align: center; margin-bottom: 6px; font-size: 13pt; color: #475569; }
  .garuda-mark { display: inline-block; border: 1px dashed #94a3b8; border-radius: 8px; padding: 6px 14px; font-size: 12pt; }
  .doc-title { text-align: center; font-weight: bold; font-size: 17pt; line-height: 1.35; }
  .divider { text-align: center; margin: 4px 0 10px; letter-spacing: 1px; }
  .indent { text-indent: 2.2cm; text-align: justify; margin: 6px 0; }
  .duty-item { text-indent: 2.2cm; text-align: justify; margin: 3px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 15pt; }
  th, td { border: 1px solid #000; padding: 6px 8px; vertical-align: top; }
  th { text-align: center; font-weight: bold; }
  .center { text-align: center; }
  .sign-block { margin-top: 24px; margin-left: 42%; text-align: center; line-height: 1.45; }
  .sign-space { height: 34px; }
  .member-row { display: flex; justify-content: space-between; gap: 10px; margin: 2px 0; }
  .next-prov { margin-top: 18px; text-align: right; font-size: 15pt; }
  @media print {
    .toolbar { display: none !important; }
    .garuda-mark { border-color: transparent; color: transparent; height: 26mm; }
    .page { max-width: none; margin: 0; padding: 0; }
  }
`;

const NUMERAL_TOGGLE_SCRIPT = `
  let useThai = true;
  const th = ['๐','๑','๒','๓','๔','๕','๖','๗','๘','๙'];
  function applyDigits(toTh) {
    const walker = document.createTreeWalker(document.getElementById('doc-root'), NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      n.nodeValue = toTh
        ? n.nodeValue.replace(/\\d/g, d => th[Number(d)])
        : n.nodeValue.replace(/[๐-๙]/g, d => String(th.indexOf(d)));
    }
  }
  function toggleDigits() {
    useThai = !useThai;
    applyDigits(useThai);
    document.getElementById('digit-btn').textContent = useThai ? 'สลับเป็นเลขอารบิก (0-9)' : 'สลับเป็นเลขไทย (๐-๙)';
  }
  window.addEventListener('DOMContentLoaded', () => applyDigits(true));
`;

/**
 * ฉบับที่ 1: พิมพ์ประกาศนายทะเบียน เรื่อง การขึ้นทะเบียนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน (ตาราง 5 ช่อง)
 */
export async function openRegistrarAnnouncementPrint(centers: MasterCenter[], opts: OfficialPrintOptions = {}) {
  if (centers.length === 0) return;
  const cfg = await fetchRegistrySettings();
  const batchTxt = opts.batchNo?.trim() || `..../${new Date().getFullYear() + 543}`;
  const dateTxt = formatOfficialThaiDate(opts.signedDateIso);

  const rowsHtml = centers
    .map((c, idx) => {
      const title = formatOfficialCenterTitle(c);
      const addr = formatOfficialLocationAddress(c);
      const ownerRef = deriveOwnerRefCode(c.center_code, c.owner_ref_code);
      return `
        <tr>
          <td class="center" style="width:8%;">${idx + 1}</td>
          <td style="width:26%;">${escapeHtml(title)}</td>
          <td style="width:30%;">${escapeHtml(addr)}</td>
          <td class="center" style="width:17%;">${escapeHtml(c.center_code)}</td>
          <td class="center" style="width:19%;">${escapeHtml(ownerRef)}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8" />
    <title>${escapeHtml(toThaiDigits(`ประกาศนายทะเบียน ครั้งที่ ${batchTxt}`))}</title>
    <style>${SHARED_GOV_STYLE}</style></head><body>
    <div class="toolbar">
      <span style="margin-right:auto;font-weight:700;">ร่างประกาศนายทะเบียน (${centers.length} ศูนย์)</span>
      <button id="digit-btn" type="button" class="btn-secondary" onclick="toggleDigits()">สลับเป็นเลขอารบิก (0-9)</button>
      <button type="button" class="btn-primary" onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button>
    </div>
    <div id="doc-root" class="page">
      <div class="garuda-box"><span class="garuda-mark">[พื้นที่ตราครุฑราชการ 3 ซม.]</span></div>
      <div class="doc-title">
        ประกาศนายทะเบียน<br/>
        เรื่อง การขึ้นทะเบียนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน<br/>
        ตามพระราชบัญญัติการไกล่เกลี่ยข้อพิพาท พ.ศ. 2562 ครั้งที่ ${escapeHtml(batchTxt)}
      </div>
      <div class="divider">--------------------------------------</div>
      <p class="indent">โดยที่เป็นการสมควรขึ้นทะเบียนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนเพื่อดำเนินงานเกี่ยวกับการไกล่เกลี่ยข้อพิพาทภาคประชาชน ตามพระราชบัญญัติการไกล่เกลี่ยข้อพิพาท พ.ศ. 2562</p>
      <p class="indent">อาศัยอำนาจตามความในข้อ 5 และข้อ 18 แห่งระเบียบกรมคุ้มครองสิทธิและเสรีภาพ ว่าด้วยการไกล่เกลี่ยข้อพิพาทของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน พ.ศ. 2562 และที่แก้ไขเพิ่มเติม นายทะเบียนจึงออกประกาศไว้ ดังต่อไปนี้</p>
      <p class="indent">ข้อ 1 ให้ขึ้นทะเบียนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนตามระเบียบกรมคุ้มครองสิทธิและเสรีภาพ ว่าด้วยการไกล่เกลี่ยข้อพิพาทของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน พ.ศ. 2562 และที่แก้ไขเพิ่มเติม และกำหนดเลขทะเบียนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน และเลขประจำของเจ้าของเรื่องของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ดังต่อไปนี้</p>
      <table>
        <thead>
          <tr>
            <th>ลำดับ</th>
            <th>ชื่อศูนย์</th>
            <th>ที่ตั้ง</th>
            <th>เลขทะเบียนศูนย์<br/>ไกล่เกลี่ยข้อพิพาท<br/>ภาคประชาชน</th>
            <th>เลขประจำของเจ้าของเรื่อง<br/>ของศูนย์ไกล่เกลี่ย<br/>ข้อพิพาทภาคประชาชน</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <p class="indent" style="margin-top:14px;">ข้อ 2 ประกาศนี้ให้ใช้บังคับตั้งแต่วันประกาศเป็นต้นไป</p>
      <p style="text-align:center;margin-top:12px;">ประกาศ ณ วันที่ ${escapeHtml(dateTxt)}</p>
      <div class="sign-block">
        <div class="sign-space"></div>
        <div>(${escapeHtml(cfg.registrar_name)})</div>
        ${cfg.registrar_position_1 ? `<div>${escapeHtml(cfg.registrar_position_1)}</div>` : ''}
        ${cfg.registrar_position_2 ? `<div>${escapeHtml(cfg.registrar_position_2)}</div>` : ''}
        <div>นายทะเบียน</div>
      </div>
    </div>
    <script>${NUMERAL_TOGGLE_SCRIPT}</script>
  </body></html>`;

  const win = window.open('', '_blank', 'width=1020,height=840');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

/**
 * ฉบับที่ 2: พิมพ์คำสั่งนายทะเบียน เรื่อง แต่งตั้งคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน + บัญชีแนบท้ายแยกศูนย์
 */
export async function openRegistrarAppointmentOrderPrint(centers: MasterCenter[], opts: OfficialPrintOptions = {}) {
  if (centers.length === 0) return;
  const cfg = await fetchRegistrySettings();
  const centerIds = centers.map((c) => c.id);
  const { data: committees } = await supabase
    .from('mediation_center_committees')
    .select('center_id, legacy_center_key, title, first_name, last_name, committee_role, term_status')
    .in('center_id', centerIds)
    .neq('term_status', 'deleted')
    .neq('term_status', 'expired');

  const byCenter = new Map<string, any[]>();
  for (const row of committees || []) {
    const cid = String(row.center_id || '');
    if (!cid) continue;
    const arr = byCenter.get(cid) || [];
    arr.push(row);
    byCenter.set(cid, arr);
  }

  const orderNoTxt = opts.orderNo?.trim() ? `${opts.orderNo.trim()}/${opts.orderYear || new Date().getFullYear() + 543}` : `..../${opts.orderYear || new Date().getFullYear() + 543}`;
  const batchTxt = opts.batchNo?.trim() || `..../${opts.orderYear || new Date().getFullYear() + 543}`;
  const dateTxt = formatOfficialThaiDate(opts.signedDateIso);

  const annexPages = centers
    .map((c, idx) => {
      const sortedMembers = sortCommitteesForOfficialOrder(byCenter.get(c.id) || []);
      const membersHtml =
        sortedMembers.length === 0
          ? '<div>- ยังไม่มีรายชื่อคณะทำงาน -</div>'
          : sortedMembers
              .map(
                (m, mIdx) => `
                  <div class="member-row">
                    <span>${mIdx + 1} ${escapeHtml(m.fullName)}</span>
                    <span style="min-width:175px;">${escapeHtml(m.officialRole)}</span>
                  </div>`
              )
              .join('');
      const nextCenter = centers[idx + 1];
      return `
        <div class="page page-break">
          <div style="font-weight:bold;line-height:1.4;">
            บัญชีแนบท้าย<br/>
            คำสั่งนายทะเบียน ที่ ${escapeHtml(orderNoTxt)}<br/>
            ลงวันที่ ${escapeHtml(dateTxt)}
          </div>
          <table>
            <thead>
              <tr>
                <th style="width:10%;">ลำดับ</th>
                <th style="width:18%;">จังหวัด</th>
                <th>คณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="center">${idx + 1}</td>
                <td class="center">${escapeHtml(c.province)}</td>
                <td>
                  <div style="margin-bottom:6px;">${escapeHtml(formatOfficialCenterTitle(c))} (${escapeHtml(c.center_code)})</div>
                  ${membersHtml}
                </td>
              </tr>
            </tbody>
          </table>
          ${nextCenter ? `<div class="next-prov">${idx + 2}. ${escapeHtml(nextCenter.province)}....</div>` : ''}
        </div>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8" />
    <title>${escapeHtml(toThaiDigits(`คำสั่งนายทะเบียน ที่ ${orderNoTxt}`))}</title>
    <style>${SHARED_GOV_STYLE}</style></head><body>
    <div class="toolbar">
      <span style="margin-right:auto;font-weight:700;">ร่างคำสั่งนายทะเบียน + บัญชีแนบท้าย (${centers.length} ศูนย์)</span>
      <button id="digit-btn" type="button" class="btn-secondary" onclick="toggleDigits()">สลับเป็นเลขอารบิก (0-9)</button>
      <button type="button" class="btn-primary" onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button>
    </div>
    <div id="doc-root">
      <div class="page">
        <div class="garuda-box"><span class="garuda-mark">[พื้นที่ตราครุฑราชการ 3 ซม.]</span></div>
        <div class="doc-title">
          คำสั่งนายทะเบียน<br/>
          ที่ ${escapeHtml(orderNoTxt)}<br/>
          เรื่อง แต่งตั้งคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน<br/>
          ครั้งที่ ${escapeHtml(batchTxt)}
        </div>
        <div class="divider">--------------------------------------</div>
        <p class="indent">โดยที่เป็นการสมควรแต่งตั้งคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน เพื่อดำเนินงานเกี่ยวกับการไกล่เกลี่ยข้อพิพาทภาคประชาชน ตามพระราชบัญญัติการไกล่เกลี่ยข้อพิพาท พ.ศ. 2562 ให้เป็นไปอย่างมีประสิทธิภาพ</p>
        <p class="indent">อาศัยอำนาจตามความในข้อ 5 ข้อ 13 ข้อ 14 ข้อ 15 และข้อ 16 แห่งระเบียบกรมคุ้มครองสิทธิและเสรีภาพ ว่าด้วยการไกล่เกลี่ยข้อพิพาทของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน พ.ศ. 2562 และที่แก้ไขเพิ่มเติม ประกอบกับประกาศนายทะเบียน เรื่อง การขึ้นทะเบียนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ตามพระราชบัญญัติการไกล่เกลี่ยข้อพิพาท พ.ศ. 2562 จึงแต่งตั้งคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน จำนวน ${centers.length} ศูนย์ ตามบัญชีแนบท้าย โดยมีหน้าที่และอำนาจ ดังนี้</p>
        <p class="duty-item">1. ประสานจัดกระบวนการไกล่เกลี่ยข้อพิพาท</p>
        <p class="duty-item">2. จัดทำแผนการดำเนินงานและการใช้จ่ายงบประมาณของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</p>
        <p class="duty-item">3. เสนอขอรับเงินอุดหนุนเพื่อเป็นค่าใช้จ่ายในการดำเนินการของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ตามระเบียบที่อธิบดีกรมคุ้มครองสิทธิและเสรีภาพกำหนดโดยความเห็นชอบของกระทรวงการคลัง</p>
        <p class="duty-item">4. ส่งเสริมการรับรู้เกี่ยวกับการไกล่เกลี่ยข้อพิพาท และการคุ้มครองสิทธิและเสรีภาพและสิทธิมนุษยชน</p>
        <p class="duty-item">5. ประสานการดำเนินงานเกี่ยวกับการไกล่เกลี่ยข้อพิพาททางแพ่งและทางอาญาระหว่างหน่วยงานในพื้นที่ เพื่อให้เป็นไปตามกฎหมายว่าด้วยการไกล่เกลี่ยข้อพิพาท</p>
        <p class="duty-item">6. รายงานผลการดำเนินงานต่อกรมคุ้มครองสิทธิและเสรีภาพเป็นประจำทุกเดือน</p>
        <p class="indent">ทั้งนี้ ให้คณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชนที่ได้รับแต่งตั้ง มีวาระในการดำรงตำแหน่ง ${cfg.default_term_years} ปี นับตั้งแต่วันที่แต่งตั้ง</p>
        <p style="text-align:center;margin-top:12px;">สั่ง ณ วันที่ ${escapeHtml(dateTxt)}</p>
        <div class="sign-block">
          <div class="sign-space"></div>
          <div>(${escapeHtml(cfg.registrar_name)})</div>
          ${cfg.registrar_position_1 ? `<div>${escapeHtml(cfg.registrar_position_1)}</div>` : ''}
          ${cfg.registrar_position_2 ? `<div>${escapeHtml(cfg.registrar_position_2)}</div>` : ''}
          <div>นายทะเบียน</div>
        </div>
      </div>
      ${annexPages}
    </div>
    <script>${NUMERAL_TOGGLE_SCRIPT}</script>
  </body></html>`;

  const win = window.open('', '_blank', 'width=1020,height=840');
  if (!win) return;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
