export type ComputedRoundStatusCode =
  | 'closed'
  | 'paused'
  | 'unscheduled'
  | 'upcoming'
  | 'open'
  | 'reviewing';

export interface ComputedRoundStatus {
  code: ComputedRoundStatusCode;
  label: string;
  badgeClass: string;
  isAcceptingApplications: boolean;
  isLocked: boolean;
}

/**
 * คำนวณสถานะรอบประกวดอัตโนมัติจากวันเปิด-ปิดรับสมัครจริง
 * - status = 'closed' -> ปิดรอบประกาศผลแล้ว (ล็อกแก้ไขถาวรจนกว่าจะปลดล็อก)
 * - status = 'draft'  -> พักรับสมัครชั่วคราว (ใช้เฉพาะกรณีฉุกเฉิน/ตั้งเกณฑ์ยังไม่เสร็จ)
 * - status อื่นๆ      -> คำนวณอัตโนมัติจาก start_date / end_date
 */
export function computeAutoRoundStatus(
  dbStatus: string | null | undefined,
  startDate: string | null | undefined,
  endDate: string | null | undefined,
  now: Date = new Date()
): ComputedRoundStatus {
  const st = String(dbStatus || 'open').trim();
  if (st === 'closed') {
    return {
      code: 'closed',
      label: 'ปิดรอบประกาศผลแล้ว',
      badgeClass: 'border-slate-300 bg-slate-100 text-slate-700',
      isAcceptingApplications: false,
      isLocked: true,
    };
  }
  if (st === 'draft') {
    return {
      code: 'paused',
      label: 'พักรับสมัครชั่วคราว',
      badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
      isAcceptingApplications: false,
      isLocked: false,
    };
  }

  const sd = String(startDate || '').trim().slice(0, 10);
  const ed = String(endDate || '').trim().slice(0, 10);
  if (!sd || !ed) {
    return {
      code: 'unscheduled',
      label: 'ยังไม่กำหนดวันรับสมัคร',
      badgeClass: 'border-amber-300 bg-amber-50 text-amber-900',
      isAcceptingApplications: false,
      isLocked: false,
    };
  }

  const start = new Date(`${sd}T00:00:00`);
  const end = new Date(`${ed}T23:59:59`);
  if (now < start) {
    return {
      code: 'upcoming',
      label: 'รอเปิดรับสมัคร',
      badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
      isAcceptingApplications: false,
      isLocked: false,
    };
  }
  if (now <= end) {
    return {
      code: 'open',
      label: 'กำลังเปิดรับสมัคร',
      badgeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
      isAcceptingApplications: true,
      isLocked: false,
    };
  }
  return {
    code: 'reviewing',
    label: 'ปิดรับสมัคร • อยู่ระหว่างตรวจประเมิน',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    isAcceptingApplications: false,
    isLocked: false,
  };
}
