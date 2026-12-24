export function addDaysIso(iso: string, days: number): string {
  const parts = String(iso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return d.toISOString().slice(0, 10);
}

export function addTermYearsIso(startIso: string, years = 3): string {
  const parts = String(startIso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const maxDay = new Date(Date.UTC(parts[0] + years, parts[1], 0)).getUTCDate();
  const d = new Date(Date.UTC(parts[0] + years, parts[1] - 1, Math.min(parts[2], maxDay)));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function formatThaiDateMedium(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' }).format(d);
}
