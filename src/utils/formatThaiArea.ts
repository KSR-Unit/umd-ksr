/**
 * จัดรูปแบบชื่อที่ตั้ง (ตำบล/แขวง อำเภอ/เขต จังหวัด) ตามมาตรฐานราชการไทย
 * - กรุงเทพมหานคร: แขวง... เขต... กรุงเทพมหานคร
 * - ต่างจังหวัด: ตำบล... อำเภอ... จังหวัด... (หรือแบบย่อ ต. อ. จ. เมื่อพื้นที่จำกัด)
 */
export function formatThaiArea(
  subdistrict?: string | null,
  district?: string | null,
  province?: string | null,
  compact = false
): string {
  const prov = (province || '').trim();
  const dist = (district || '').trim();
  const sub = (subdistrict || '').trim();
  const isBkk = prov === 'กรุงเทพมหานคร' || prov === 'กทม.';

  if (isBkk) {
    const parts: string[] = [];
    if (sub) parts.push(`แขวง${sub}`);
    if (dist) parts.push(`เขต${dist}`);
    parts.push(compact ? 'กทม.' : 'กรุงเทพมหานคร');
    return parts.join(' ');
  }

  const parts: string[] = [];
  if (sub) parts.push(`${compact ? 'ต.' : 'ตำบล'}${sub}`);
  if (dist) parts.push(`${compact ? 'อ.' : 'อำเภอ'}${dist}`);
  if (prov) parts.push(`${compact ? 'จ.' : 'จังหวัด'}${prov}`);
  return parts.join(' ') || '-';
}
