import type { MasterCenter } from '@/types/staffCenters';

interface Props {
  form: Partial<MasterCenter>;
  disabled?: boolean;
  onChange: (values: Partial<MasterCenter>) => void;
}

const thaiDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'long', timeZone: 'UTC' });
const thaiMonths = Array.from({ length: 12 }, (_, index) =>
  ['long', 'short'].map((month) => new Intl.DateTimeFormat('th-TH', {
    month: month as 'long' | 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(2000, index))),
  ),
);

function getCalendarDate({ application_day, application_month, application_year }: Partial<MasterCenter>) {
  const monthText = application_month?.trim() ?? '';
  const month = Number(monthText) || thaiMonths.findIndex((names) => names.includes(monthText)) + 1;
  const day = Number(application_day);
  const year = Number(application_year) - 543;
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return '';
  const value = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : '';
}

export function CenterApplicationFields({ form, disabled = false, onChange }: Props) {
  const date = getCalendarDate(form);
  const oldDate = [form.application_day, form.application_month, form.application_year].filter(Boolean).join(' ');
  return (
    <label className="block space-y-1 text-sm font-semibold">
      <span>วันที่ในแบบคำขอ</span>
      <input type="date" min="1000-01-01" max="9999-12-31" disabled={disabled} value={date}
        className="block min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
        onChange={(event) => {
          const [year, month, day] = event.target.value.split('-');
          onChange({
            application_day: day || null,
            application_month: month || null,
            application_year: year ? String(Number(year) + 543) : null,
          });
        }} />
      {(date || oldDate) && <span className="block font-normal text-slate-600">
        {date ? thaiDate.format(new Date(date)) : `วันที่ที่บันทึกไว้ ${oldDate}`}
      </span>}
    </label>
  );
}
