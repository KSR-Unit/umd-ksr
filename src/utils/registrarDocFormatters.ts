import type { CenterCommittee, MasterCenter } from '@/types/staffCenters';
import { formatThaiArea } from '@/utils/formatThaiArea';

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

export function escapeHtml(val?: string | null): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function toThaiDigits(val: string | number): string {
  return String(val).replace(/\d/g, (d) => THAI_DIGITS[Number(d)] ?? d);
}

export function formatOfficialThaiDate(isoDate?: string | null): string {
  if (!isoDate) return '......... .................... พ.ศ. ............';
  const [y, m, d] = isoDate.split('-').map((x) => parseInt(x, 10));
  if (!y || !m || !d || m < 1 || m > 12) return isoDate;
  const beYear = y > 2400 ? y : y + 543;
  return `${d} ${THAI_MONTHS[m - 1]} พ.ศ. ${beYear}`;
}

export function addYearsIsoDate(isoDate: string, years = 3): string {
  const [y, m, d] = isoDate.split('-').map((x) => parseInt(x, 10));
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y + years, m - 1, d));
  return dt.toISOString().slice(0, 10);
}

export function deriveOwnerRefCode(centerCode?: string | null, customRef?: string | null): string {
  if (customRef && customRef.trim()) return customRef.trim();
  const raw = String(centerCode || '').trim();
  if (!raw) return '-';
  const stripped = raw.replace(/^ศกช\.?\s*/, '').trim();
  return `ยธ 0403 (${stripped})`;
}

/**
 * ชื่อศูนย์อย่างเป็นทางการตามรูปแบบประกาศและคำสั่งนายทะเบียน:
 * เช่น "ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ตำบลโพธิ์เสด็จ (02) อำเภอเมืองนครศรีธรรมราช จังหวัดนครศรีธรรมราช"
 */
export function formatOfficialCenterTitle(c: MasterCenter): string {
  const isBkk = (c.province || '').trim() === 'กรุงเทพมหานคร';
  const seqMatch = String(c.center_code || '').trim().match(/\d{4}(\d{2})$/);
  const seqSuffix = seqMatch && seqMatch[1] !== '01' ? ` (${seqMatch[1]})` : '';
  const sub = (c.subdistrict || '').trim();
  const dist = (c.district || '').trim();
  const prov = (c.province || '').trim();

  if (isBkk) {
    const subTxt = sub ? `${sub.startsWith('แขวง') ? sub : `แขวง${sub}`}${seqSuffix}` : '';
    const distTxt = dist ? (dist.startsWith('เขต') ? dist : `เขต${dist}`) : '';
    return ['ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน', subTxt, distTxt, 'กรุงเทพมหานคร'].filter(Boolean).join(' ');
  }
  const subTxt = sub ? `${sub.startsWith('ตำบล') ? sub : `ตำบล${sub}`}${seqSuffix}` : '';
  const distTxt = dist ? (dist.startsWith('อำเภอ') ? dist : `อำเภอ${dist}`) : '';
  const provTxt = prov ? (prov.startsWith('จังหวัด') ? prov : `จังหวัด${prov}`) : '';
  return ['ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน', subTxt, distTxt, provTxt].filter(Boolean).join(' ');
}

/**
 * ที่ตั้งศูนย์ตามช่อง "ที่ตั้ง" ในประกาศนายทะเบียน (ไม่ซ้ำคำว่า เลขที่ / หมู่ที่)
 */
export function formatOfficialLocationAddress(c: MasterCenter): string {
  const placeCandidates = [c.village_or_building, c.name]
    .map((x) => String(x || '').trim())
    .filter((x) => x && !x.startsWith('ศูนย์ไกล่เกลี่ย'));
  const placeName = placeCandidates[0] || '';

  const addrRaw = String(c.address_no || '').trim();
  const addrTxt = addrRaw ? (addrRaw.startsWith('เลขที่') ? addrRaw : `เลขที่ ${addrRaw}`) : '';

  const mooRaw = String(c.moo || '').trim();
  const mooTxt = mooRaw ? (/^หมู่/.test(mooRaw) ? mooRaw : `หมู่ที่ ${mooRaw}`) : '';

  const roadTxt = String(c.road_soi || '').trim();
  const areaTxt = formatThaiArea(c.subdistrict, c.district, c.province);

  return [placeName, addrTxt, mooTxt, roadTxt, areaTxt].filter(Boolean).join(' ') || '-';
}

/**
 * เรียงลำดับและจัดชื่อตำแหน่งตามบัญชีแนบท้ายคำสั่งนายทะเบียน:
 * 1. ประธานคณะทำงาน -> 2. รองประธานคณะทำงาน -> 3..N-2. คณะทำงาน -> N-1. คณะทำงานและเหรัญญิก -> N. คณะทำงานและเลขานุการ
 */
export function sortCommitteesForOfficialOrder(
  list: Pick<CenterCommittee, 'title' | 'first_name' | 'last_name' | 'committee_role' | 'term_status'>[]
) {
  const active = list.filter(
    (m) =>
      m.term_status !== 'deleted' &&
      m.term_status !== 'expired' &&
      !String(m.committee_role || '').includes('ที่ปรึกษา') &&
      !String(m.committee_role || '').includes('หมดวาระ')
  );

  const rankOf = (role: string) => {
    const r = role.trim();
    if (r.includes('รองประธาน')) return 2;
    if (r.includes('ประธาน')) return 1;
    if (r.includes('เหรัญญิก')) return 4;
    if (r.includes('เลขานุการ') && !r.includes('ผู้ช่วย')) return 5;
    return 3;
  };

  const officialRoleLabel = (role: string) => {
    const rk = rankOf(role);
    if (rk === 1) return 'ประธานคณะทำงาน';
    if (rk === 2) return 'รองประธานคณะทำงาน';
    if (rk === 4) return 'คณะทำงานและเหรัญญิก';
    if (rk === 5) return 'คณะทำงานและเลขานุการ';
    return 'คณะทำงาน';
  };

  return [...active]
    .sort((a, b) => rankOf(a.committee_role || '') - rankOf(b.committee_role || ''))
    .map((m) => ({
      fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(),
      officialRole: officialRoleLabel(m.committee_role || ''),
    }));
}
