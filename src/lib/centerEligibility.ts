export interface CenterOrderFields {
  status?: string | null;
  order_no?: string | null;
  order_year?: string | null;
  termination_order_no?: string | null;
  termination_order_year?: string | null;
  established_date?: string | null;
  order_date_day?: string | null;
  order_date_month?: string | null;
  order_date_year?: string | null;
}

const THAI_MONTHS: Record<string, number> = {
  'มกราคม': 1, 'ม.ค.': 1,
  'กุมภาพันธ์': 2, 'ก.พ.': 2,
  'มีนาคม': 3, 'มี.ค.': 3,
  'เมษายน': 4, 'เม.ย.': 4,
  'พฤษภาคม': 5, 'พ.ค.': 5,
  'มิถุนายน': 6, 'มิ.ย.': 6,
  'กรกฎาคม': 7, 'ก.ค.': 7,
  'สิงหาคม': 8, 'ส.ค.': 8,
  'กันยายน': 9, 'ก.ย.': 9,
  'ตุลาคม': 10, 'ต.ค.': 10,
  'พฤศจิกายน': 11, 'พ.ย.': 11,
  'ธันวาคม': 12, 'ธ.ค.': 12,
};

export function hasOrderValue(v?: string | null): boolean {
  const s = String(v || '').trim();
  return s.length > 0 && s !== '-' && s !== '0' && !s.startsWith('-');
}

/** ศูนย์ที่เปิดใช้งานจริง: มีเลขคำสั่งจริง + ปีคำสั่ง และยังไม่มีคำสั่งยุติ */
export function isActiveRegisteredCenter(c: CenterOrderFields): boolean {
  return (
    hasOrderValue(c.order_no) &&
    hasOrderValue(c.order_year) &&
    !hasOrderValue(c.termination_order_no) &&
    String(c.status || '').trim() !== 'ยุติ'
  );
}

/** แปลงวันที่ขึ้นทะเบียน (ยึด established_date เป็นหลัก และใช้ order_date_day/month/year เป็นรอง) */
export function parseOrderSignedDate(c: CenterOrderFields): Date | null {
  if (c.established_date) {
    const iso = String(c.established_date).slice(0, 10);
    const parts = iso.split('-').map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      return new Date(parts[0], parts[1] - 1, parts[2]);
    }
  }
  const d = parseInt(String(c.order_date_day || '').trim(), 10);
  const rawM = String(c.order_date_month || '').trim();
  const m = THAI_MONTHS[rawM] || parseInt(rawM, 10);
  let y = parseInt(String(c.order_date_year || '').trim(), 10);
  if (!d || !m || !y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (y > 2400) y -= 543;
  return new Date(y, m - 1, d);
}

/** คำนวณวันตัดรอบขึ้นทะเบียน (YYYY-MM-DD) โดยยึดวันที่กำหนดตรงเป็นหลัก หรือคำนวณย้อนหลัง minYears ปีจากวันปิดรับสมัคร */
export function resolveRegisteredCutoffDate(
  endDateStr?: string | null,
  minYears = 1,
  explicitBeforeDate?: string | null
): string | null {
  const direct = String(explicitBeforeDate || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(direct)) return direct;
  if (minYears <= 0) return null;
  const endRaw = String(endDateStr || '').trim().slice(0, 10);
  const parts = endRaw.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const targetYear = parts[0] - minYears;
  const targetMonth = parts[1];
  const lastDayOfMonth = new Date(targetYear, targetMonth, 0).getDate();
  const targetDay = Math.min(parts[2], lastDayOfMonth);
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

/** ตรวจสอบว่าศูนย์ขึ้นทะเบียนไม่เกินวันที่ตัดรอบ (cutoffDateStr = YYYY-MM-DD) */
export function isCenterRegisteredOnOrBefore(
  c: CenterOrderFields,
  cutoffDateStr?: string | null
): boolean {
  const cutoffRaw = String(cutoffDateStr || '').trim().slice(0, 10);
  if (!cutoffRaw) return true;
  const signed = parseOrderSignedDate(c);
  if (!signed) return false;
  const parts = cutoffRaw.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return false;
  const cutoff = new Date(parts[0], parts[1] - 1, parts[2]);
  return signed <= cutoff;
}

/** ตรวจสอบว่าขึ้นทะเบียนผ่านเกณฑ์ระยะเวลา (รองรับทั้งวันตัดรอบกำหนดตรง และคำนวณย้อนหลัง minYears ปี) */
export function isCenterEstablishedAtLeastYears(
  c: CenterOrderFields,
  endDateStr?: string | null,
  minYears = 1,
  explicitBeforeDate?: string | null
): boolean {
  const cutoff = resolveRegisteredCutoffDate(endDateStr, minYears, explicitBeforeDate);
  if (!cutoff) return minYears <= 0;
  return isCenterRegisteredOnOrBefore(c, cutoff);
}

export function isCenterEstablishedAtLeastOneYear(
  c: CenterOrderFields,
  endDateStr?: string | null
): boolean {
  return isCenterEstablishedAtLeastYears(c, endDateStr, 1);
}
