export interface CenterOrderFields {
  order_no?: string | null;
  order_year?: string | null;
  termination_order_no?: string | null;
  termination_order_year?: string | null;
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
  return s.length > 0 && s !== '-';
}

/** ศูนย์ที่เปิดใช้งานจริง: มีเลขคำสั่ง + ปีคำสั่ง และยังไม่มีเลขคำสั่งยุติ + ปียุติ */
export function isActiveRegisteredCenter(c: CenterOrderFields): boolean {
  return (
    hasOrderValue(c.order_no) &&
    hasOrderValue(c.order_year) &&
    !hasOrderValue(c.termination_order_no) &&
    !hasOrderValue(c.termination_order_year)
  );
}

/** แปลงวันที่นายทะเบียนลงนาม (คอลัมน์ AN-AP) เป็น Date */
export function parseOrderSignedDate(c: CenterOrderFields): Date | null {
  const d = parseInt(String(c.order_date_day || '').trim(), 10);
  const rawM = String(c.order_date_month || '').trim();
  const m = THAI_MONTHS[rawM] || parseInt(rawM, 10);
  let y = parseInt(String(c.order_date_year || '').trim(), 10);
  if (!d || !m || !y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (y > 2400) y -= 543;
  return new Date(y, m - 1, d);
}

/** ตรวจสอบว่าตั้งมาแล้วไม่น้อยกว่า 1 ปี จนถึงวันปิดรับสมัคร (end_date) */
export function isCenterEstablishedAtLeastOneYear(c: CenterOrderFields, endDateStr?: string | null): boolean {
  const signed = parseOrderSignedDate(c);
  if (!signed || !endDateStr) return false;
  const end = new Date(endDateStr);
  if (Number.isNaN(end.getTime())) return false;
  const oneYearLater = new Date(signed.getFullYear() + 1, signed.getMonth(), signed.getDate());
  return end >= oneYearLater;
}
