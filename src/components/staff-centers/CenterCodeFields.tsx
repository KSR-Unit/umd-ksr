export function getCenterCode(
  areaCode: string | undefined,
  provinceAbbr: string,
  existingCenters: { center_code: string | null }[],
) {
  const prefix = areaCode && /^\d{4}$/.test(areaCode) && provinceAbbr.trim()
    ? `ศกช.${provinceAbbr.trim()} ${areaCode}`
    : '';
  const used = new Set<string>();
  const compactPrefix = prefix.replace(/\s/g, '');
  for (const center of existingCenters) {
    const code = center.center_code?.replace(/\s/g, '') ?? '';
    const suffix = code.slice(compactPrefix.length);
    if (prefix && code.startsWith(compactPrefix) && /^\d{2}$/.test(suffix)) used.add(suffix);
  }
  const next = Math.max(0, ...Array.from(used, Number)) + 1;
  return { prefix, used, suggested: prefix && next <= 99 ? String(next).padStart(2, '0') : '' };
}

interface Props {
  prefix: string;
  sequence: string;
  onChange: (value: string) => void;
}

export function CenterCodeFields({ prefix, sequence, onChange }: Props) {
  return (
    <div className="space-y-1 text-sm">
      <p className="font-semibold">รหัสศูนย์</p>
      <div className="flex min-h-11 items-center gap-2">
      <span className="text-slate-700" aria-live="polite">{prefix || 'เลือกจังหวัด อำเภอ และตำบล'}</span>
      {prefix && <input aria-label="เลขท้ายรหัสศูนย์ 2 หลัก"
        className="min-h-11 w-14 rounded-lg border border-slate-300 bg-white text-center text-base"
        required inputMode="numeric" pattern="[0-9]{2}" maxLength={2}
        value={sequence} onFocus={(event) => event.target.select()}
        onChange={(event) => onChange(event.target.value.replace(/[^0-9]/g, ''))} />}
      </div>
    </div>
  );
}
