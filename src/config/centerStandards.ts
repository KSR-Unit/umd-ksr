import type { CenterAssessment, CenterCommittee, GradeTierRule, MasterCenter } from '@/types/staffCenters';

export interface ScoreOption {
  score: number;
  label: string;
}

export interface IndicatorDef {
  code: string;
  label: string;
  maxScore: number;
  options: ScoreOption[];
}

export interface DomainDef {
  id: string;
  title: string;
  weight: number;
  indicators: IndicatorDef[];
}

export const COMMITTEE_ROLE_OPTIONS = [
  'ประธานคณะทำงาน',
  'รองประธานคณะทำงาน',
  'เหรัญญิกและคณะทำงาน',
  'เลขานุการและคณะทำงาน',
  'คณะทำงาน',
  'ที่ปรึกษา',
] as const;

export function isCoreExecutiveRole(role?: string | null): boolean {
  const r = (role || '').trim();
  if (!r || r.includes('ที่ปรึกษา') || r.includes('ผู้ช่วย') || r.includes('หมดวาระ')) return false;
  return r.includes('ประธาน') || r.includes('รองประธาน') || r.includes('เหรัญญิก') || r.includes('เลขานุการ');
}

export const PENDING_CENTER_STATUSES = ['รอตรวจตั้ง', 'ขาดคำขอ', 'ไม่พร้อมขึ้น'] as const;
export const READY_CENTER_STATUSES = ['พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง'] as const;

export function isPendingCenterStatus(status?: string | null): boolean {
  return PENDING_CENTER_STATUSES.includes((status || '').trim() as any);
}

export function isReadyCenterStatus(status?: string | null): boolean {
  return READY_CENTER_STATUSES.includes((status || '').trim() as any);
}

export function isRealOrderNo(val?: string | null): boolean {
  const s = String(val || '').trim();
  return Boolean(s) && !s.startsWith('-') && s !== '0';
}

export function isTerminatedCenterRecord(center?: { status?: string | null; termination_order_no?: string | null } | null): boolean {
  if (!center) return false;
  return isRealOrderNo(center.termination_order_no) || String(center.status || '').trim() === 'ยุติ';
}

export function isExcludedFromQuota15(role?: string | null, termStatus?: string | null): boolean {
  if (termStatus === 'expired' || termStatus === 'deleted') return true;
  const r = (role || '').trim();
  return r.includes('หมดวาระ') || r.includes('ที่ปรึกษา');
}

export function getRoleBucket(role?: string | null): 'president' | 'vice' | 'treasurer' | 'secretary' | 'member' | 'advisor' {
  const r = (role || '').trim();
  if (r.includes('ที่ปรึกษา')) return 'advisor';
  if (r.includes('รองประธาน')) return 'vice';
  if (r.includes('ประธาน')) return 'president';
  if (r.includes('เหรัญญิก')) return 'treasurer';
  if (r.includes('เลขานุการ') && !r.includes('ผู้ช่วย')) return 'secretary';
  return 'member';
}

export function evaluateEstablishmentAssessments(
  assessments: CenterAssessment[] = [],
  passThreshold = 50
): { hasEstScore: boolean; isEstPassed: boolean } {
  const estList = assessments.filter((a) => a.assessment_type === 'establishment');
  if (estList.length === 0) return { hasEstScore: false, isEstPassed: false };
  const isEstPassed = estList.some((a) => {
    const raw = (a.raw_data || {}) as Record<string, any>;
    const sc =
      typeof raw.weighted_total === 'number'
        ? raw.weighted_total
        : typeof raw.total_score === 'number'
          ? raw.total_score
          : null;
    if (sc !== null) return sc > passThreshold;
    if (typeof raw.passed === 'boolean') return raw.passed;
    const g = `${a.grade_tier || ''} ${a.assessment_result || ''}`;
    return /(A|B|C|D|ผ่าน)/.test(g);
  });
  return { hasEstScore: true, isEstPassed };
}

export function checkCenterReadiness(
  center: MasterCenter,
  committees: CenterCommittee[],
  maxQuota = 15,
  assessments: CenterAssessment[] = [],
  passThreshold = 50
) {
  const hasAddress = Boolean(center.province?.trim() && center.district?.trim() && center.subdistrict?.trim());
  const validCommittees = committees.filter((c) => c.term_status !== 'deleted');
  const activeMembers = validCommittees.filter((c) => !isExcludedFromQuota15(c.committee_role, c.term_status));
  const activeCount = activeMembers.length;
  const withinQuota = activeCount > 0 && activeCount <= maxQuota;

  const buckets = new Set(activeMembers.map((c) => getRoleBucket(c.committee_role)));
  const missingRoles: string[] = [];
  if (!buckets.has('president')) missingRoles.push('ประธานคณะทำงาน');
  if (!buckets.has('vice')) missingRoles.push('รองประธานคณะทำงาน');
  if (!buckets.has('treasurer')) missingRoles.push('เหรัญญิกและคณะทำงาน');
  if (!buckets.has('secretary')) missingRoles.push('เลขานุการและคณะทำงาน');
  if (!buckets.has('member')) missingRoles.push('คณะทำงาน');

  const isQualificationReady = hasAddress && withinQuota && missingRoles.length === 0;
  const { hasEstScore, isEstPassed } = evaluateEstablishmentAssessments(assessments, passThreshold);

  return {
    hasAddress,
    activeCount,
    withinQuota,
    hasAll5Roles: missingRoles.length === 0,
    missingRoles,
    hasEstScore,
    isEstPassed,
    isQualificationReady,
    isReady: isQualificationReady && isEstPassed,
  };
}

const opt3 = (s2: string, s1: string, s0: string): ScoreOption[] => [
  { score: 2, label: s2 },
  { score: 1, label: s1 },
  { score: 0, label: s0 },
];

export const DEFAULT_GRADE_TIERS: GradeTierRule[] = [
  { minScore: 81, label: 'ระดับดีเด่น A' },
  { minScore: 71, label: 'ระดับดีมาก B' },
  { minScore: 61, label: 'ระดับดี C' },
  { minScore: 50.01, label: 'ระดับพอใช้ D' },
  { minScore: 0, label: 'ระดับต้องพัฒนา E' },
];

export function computeGradeTier(weightedTotal: number, customTiers?: GradeTierRule[]): string {
  const tiers = customTiers && customTiers.length > 0
    ? [...customTiers].sort((a, b) => b.minScore - a.minScore)
    : DEFAULT_GRADE_TIERS;
  for (const t of tiers) {
    if (weightedTotal >= t.minScore) return t.label;
  }
  return tiers[tiers.length - 1]?.label || 'ระดับต้องพัฒนา E';
}

/** (1) แบบตรวจมาตรฐานก่อนขึ้นทะเบียนศูนย์ฯ (3 ด้าน 8 ตัวชี้วัด, ค่าน้ำหนักรวม 100) */
export const ESTABLISHMENT_DOMAINS: DomainDef[] = [
  {
    id: 'est-1',
    title: 'ด้านที่ 1 โครงสร้างเชิงกายภาพ (น้ำหนัก 50 คะแนน)',
    weight: 50,
    indicators: [
      { code: '1.1', label: 'มีสำนักงานที่ตั้ง', maxScore: 2, options: opt3('มีสถานที่ตั้งในส่วนราชการ เช่น เทศบาล อบต. วัด โรงเรียน', 'มีสถานที่ตั้งส่วนตัว เช่น ที่บ้าน', 'ไม่มีสถานที่ตั้ง') },
      { code: '1.2', label: 'มีการจัดทำผังโครงสร้าง หรือรายชื่อคณะทำงานศูนย์ไกล่เกลี่ยข้อพิพาท', maxScore: 2, options: opt3('มีผังโครงสร้างหรือรายชื่อฯ เป็นปัจจุบัน', 'มีผังโครงสร้างหรือรายชื่อฯ ไม่เป็นปัจจุบัน', 'ไม่มีผังโครงสร้างหรือรายชื่อฯ') },
      { code: '1.3', label: 'มีสถานที่จัดไว้สำหรับการจัดกระบวนการไกล่เกลี่ยข้อพิพาท', maxScore: 2, options: opt3('มีสถานที่ถาวร ไม่มีสิ่งรบกวน', 'มีสถานที่สำหรับจัดกระบวนการฯ แต่มีสิ่งรบกวน', 'ไม่มีสถานที่สำหรับจัดกระบวนการฯ') },
      { code: '1.4', label: 'มีอุปกรณ์สำนักงานพร้อมสำหรับการให้บริการผู้มาขอรับบริการ', maxScore: 2, options: opt3('มีอุปกรณ์พร้อม เช่น เครื่องพิมพ์ คอมพิวเตอร์ โต๊ะ เก้าอี้', 'มีอุปกรณ์เบื้องต้น เช่น แบบฟอร์ม แฟ้มจัดเก็บเอกสาร', 'ไม่มีอุปกรณ์สำหรับการให้บริการ') },
    ],
  },
  {
    id: 'est-2',
    title: 'ด้านที่ 2 บุคลากร (น้ำหนัก 25 คะแนน)',
    weight: 25,
    indicators: [
      { code: '2.1', label: 'มีคณะทำงานประจำศูนย์ไกล่เกลี่ยข้อพิพาท', maxScore: 2, options: opt3('มีคณะทำงานฯ ติดต่อได้ตลอดเวลา', 'มีคณะทำงานฯ ติดต่อได้ในเวลาราชการ', 'ไม่มีคณะทำงานฯ') },
      { code: '2.2', label: 'มีผู้ทำหน้าที่ไกล่เกลี่ยข้อพิพาทประจำศูนย์ไกล่เกลี่ยข้อพิพาท', maxScore: 2, options: opt3('มีผู้ทำหน้าที่ไกล่เกลี่ยฯ ผ่านการฝึกอบรม จำนวน 3 คนขึ้นไป', 'มีผู้ทำหน้าที่ไกล่เกลี่ยฯ ผ่านการฝึกอบรม จำนวน 1 - 2 คน', 'ไม่มีผู้ทำหน้าที่ไกล่เกลี่ยฯ') },
    ],
  },
  {
    id: 'est-3',
    title: 'ด้านที่ 3 การบริหารจัดการ (น้ำหนัก 25 คะแนน)',
    weight: 25,
    indicators: [
      { code: '3.1', label: 'มีการประชุมคัดเลือกคณะทำงาน โดยมีการบันทึกการประชุม ภาพถ่าย เอกสารลงทะเบียน', maxScore: 2, options: opt3('มีการประชุม โดยมีบันทึก ภาพถ่าย เอกสารลงทะเบียน', 'มีการประชุม โดยไม่มีบันทึก ภาพถ่าย เอกสารลงทะเบียน', 'ไม่มีการประชุม') },
      { code: '3.2', label: 'มีรายงานผลการประชุมคณะทำงานศูนย์ไกล่เกลี่ยข้อพิพาท', maxScore: 2, options: opt3('มีการรายงานทุกครั้ง', 'มีการรายงานไม่ทุกครั้ง', 'ไม่มีการรายงาน') },
    ],
  },
];

/** (2) แบบประเมินมาตรฐานศูนย์ฯ ที่ขึ้นทะเบียน (4 ด้าน 28 ตัวชี้วัด, ค่าน้ำหนักรวม 100) */
export const ANNUAL_DOMAINS: DomainDef[] = [
  {
    id: 'ann-1',
    title: 'ด้านที่ 1 โครงสร้างเชิงกายภาพ (น้ำหนัก 5 คะแนน)',
    weight: 5,
    indicators: [
      { code: '1.1', label: 'มีสำนักงานที่ตั้ง', maxScore: 2, options: opt3('มีสถานที่ตั้งในส่วนราชการ เช่น เทศบาล อบต. วัด โรงเรียน', 'มีสถานที่ตั้งส่วนตัว เช่น ที่บ้าน', 'ไม่มีสถานที่ตั้ง') },
      { code: '1.2', label: 'มีป้ายศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ติดไว้ ณ ที่ตั้ง', maxScore: 2, options: opt3('มีป้ายถาวรแสดงชื่อศูนย์ฯ', 'มีป้ายชั่วคราวแสดงชื่อศูนย์ฯ', 'ไม่มีป้าย') },
      { code: '1.3', label: 'มีการติดประกาศคำสั่งจัดตั้งศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน', maxScore: 2, options: opt3('ติดประกาศคำสั่งตั้งศูนย์ฯ เป็นปัจจุบัน', 'ติดประกาศคำสั่งตั้งศูนย์ฯ ไม่เป็นปัจจุบัน', 'ไม่มีการติดประกาศคำสั่งตั้งศูนย์ฯ') },
      { code: '1.4', label: 'มีการจัดทำผังโครงสร้าง หรือรายชื่อคณะทำงานบริหารประจำศูนย์ฯ', maxScore: 2, options: opt3('มีผังโครงสร้างหรือรายชื่อฯ เป็นปัจจุบัน', 'มีผังโครงสร้างหรือรายชื่อฯ ไม่เป็นปัจจุบัน', 'ไม่มีผังโครงสร้างหรือรายชื่อฯ') },
      { code: '1.5', label: 'มีสถานที่จัดไว้สำหรับการจัดกระบวนการไกล่เกลี่ยข้อพิพาท', maxScore: 2, options: opt3('มีสถานที่ถาวร ไม่มีสิ่งรบกวน', 'มีสถานที่สำหรับจัดกระบวนการฯ แต่มีสิ่งรบกวน', 'ไม่มีสถานที่สำหรับจัดกระบวนการฯ') },
      { code: '1.6', label: 'มีอุปกรณ์พร้อมสำหรับการให้บริการผู้มาขอรับบริการ', maxScore: 2, options: opt3('มีอุปกรณ์พร้อม เช่น เครื่องพิมพ์ คอมพิวเตอร์ โต๊ะ เก้าอี้', 'มีอุปกรณ์เบื้องต้น เช่น แบบฟอร์ม แฟ้มจัดเก็บเอกสาร', 'ไม่มีอุปกรณ์สำหรับการให้บริการ') },
    ],
  },
  {
    id: 'ann-2',
    title: 'ด้านที่ 2 บุคลากร (น้ำหนัก 20 คะแนน)',
    weight: 20,
    indicators: [
      { code: '2.1', label: 'มีคำสั่งแต่งตั้งคณะทำงานบริหารประจำศูนย์ฯ', maxScore: 2, options: opt3('มีคำสั่งแต่งตั้งคณะทำงานฯ เป็นปัจจุบัน', 'มีคำสั่งแต่งตั้งคณะทำงานฯ แต่ไม่เป็นปัจจุบัน', 'ไม่มีคำสั่งแต่งตั้งคณะทำงานฯ') },
      { code: '2.2', label: 'มีคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน', maxScore: 2, options: opt3('มีประธาน รองประธาน เหรัญญิก เลขานุการ ครบทุกตำแหน่ง', 'มีตำแหน่งหลักไม่ครบทุกตำแหน่ง', 'ไม่มีตำแหน่งหลัก') },
      { code: '2.3', label: 'มีผู้ทำหน้าที่ไกล่เกลี่ยข้อพิพาทประจำศูนย์ฯ', maxScore: 2, options: opt3('มีผู้ทำหน้าที่ไกล่เกลี่ยฯ ผ่านการฝึกอบรม 3 คนขึ้นไป', 'มีผู้ทำหน้าที่ไกล่เกลี่ยฯ ผ่านการฝึกอบรม 1 - 2 คน', 'ไม่มีผู้ทำหน้าที่ไกล่เกลี่ยฯ') },
    ],
  },
  {
    id: 'ann-3-1',
    title: 'ด้านที่ 3.1 ระบบข้อมูล (น้ำหนัก 10 คะแนน)',
    weight: 10,
    indicators: [
      { code: '3.1.1', label: 'มีบัญชีผู้ไกล่เกลี่ยในพื้นที่', maxScore: 2, options: opt3('มีบัญชีผู้ไกล่เกลี่ยฯ ถูกต้อง ครบถ้วน และเป็นปัจจุบัน', 'มีบัญชีผู้ไกล่เกลี่ยฯ แต่ข้อมูลไม่เป็นปัจจุบัน', 'ไม่มีบัญชีผู้ไกล่เกลี่ยในพื้นที่') },
      { code: '3.1.2', label: 'มีการเก็บข้อมูลผลการปฏิบัติงานของผู้ไกล่เกลี่ยและคณะทำงานฯ', maxScore: 2, options: opt3('มีการเก็บข้อมูลถูกต้อง ครบถ้วน และเป็นปัจจุบัน', 'มีการเก็บข้อมูล แต่ไม่เป็นปัจจุบัน', 'ไม่มีการเก็บข้อมูล') },
      { code: '3.1.3', label: 'มีสรุปผลและรายงานผลการดำเนินงานทุกเดือน', maxScore: 2, options: opt3('มีสรุปผลการดำเนินงานทุกเดือน', 'มีสรุปผลการดำเนินงานบางเดือน', 'ไม่มีการสรุปผลการดำเนินงาน') },
    ],
  },
  {
    id: 'ann-3-2',
    title: 'ด้านที่ 3.2 การพัฒนาระบบงาน (น้ำหนัก 15 คะแนน)',
    weight: 15,
    indicators: [
      { code: '3.2.1', label: 'มีการประชุมคณะทำงานฯ โดยมีบันทึกการประชุม ภาพถ่าย เอกสารลงทะเบียน', maxScore: 2, options: opt3('มีการประชุม โดยมีบันทึก ภาพถ่าย เอกสารลงทะเบียน', 'มีการประชุม โดยไม่มีบันทึก ภาพถ่าย เอกสารลงทะเบียน', 'ไม่มีการประชุม') },
      { code: '3.2.2', label: 'มีรายงานผลการประชุมคณะทำงานบริหารประจำศูนย์ฯ', maxScore: 2, options: opt3('มีการรายงานผลการประชุมทุกครั้ง', 'มีการรายงานผลการประชุมไม่ทุกครั้ง', 'ไม่มีการรายงานผลการประชุม') },
      { code: '3.2.3', label: 'มีแผนดำเนินงานประจำปี', maxScore: 2, options: opt3('ครอบคลุมทั้งแผนสร้างการรับรู้และการไกล่เกลี่ยฯ', 'มีเฉพาะการสร้างการรับรู้ หรือการไกล่เกลี่ยฯ ด้านเดียว', 'ไม่มีแผนการดำเนินงานประจำปี') },
      { code: '3.2.4', label: 'มีการสรุปผลการดำเนินงานและการใช้จ่ายงบประมาณเก็บไว้ประจำศูนย์', maxScore: 2, options: opt3('มีสรุปผลการดำเนินงานและการใช้จ่ายงบประมาณถูกต้อง', 'มีสรุปผลการดำเนินงานและการใช้จ่ายงบประมาณไม่ครบถ้วน', 'ไม่มีสรุปผลการดำเนินงานและการใช้จ่ายงบประมาณ') },
    ],
  },
  {
    id: 'ann-4-1',
    title: 'ด้านที่ 4.1 การไกล่เกลี่ยข้อพิพาท (น้ำหนัก 30 คะแนน)',
    weight: 30,
    indicators: [
      { code: '4.1.1', label: 'การจัดกระบวนการไกล่เกลี่ยแล้วเสร็จภายในกำหนด', maxScore: 2, options: opt3('จัดกระบวนการฯ ตามขั้นตอนเสร็จภายในกำหนด', 'จัดกระบวนการฯ ตามขั้นตอนไม่แล้วเสร็จภายในกำหนด', 'ไม่เป็นไปตามขั้นตอนที่กำหนด') },
      { code: '4.1.2', label: 'ความขัดแย้งยุติได้', maxScore: 2, options: opt3('ยุติได้ร้อยละ 80.00 ขึ้นไป', 'ยุติได้ร้อยละ 50.00 - 79.99', 'ยุติได้ต่ำกว่าร้อยละ 50') },
      {
        code: '4.1.3',
        label: 'การจัดทำบันทึกข้อตกลงระงับข้อพิพาทถูกต้องเป็นไปตามมาตรฐาน',
        maxScore: 3,
        options: [
          { score: 3, label: 'ถูกต้องเป็นไปตามมาตรฐาน ร้อยละ 80.01 - 100' },
          { score: 2, label: 'ถูกต้องเป็นไปตามมาตรฐาน ร้อยละ 50.01 - 80.00' },
          { score: 1, label: 'ถูกต้องเป็นไปตามมาตรฐาน น้อยกว่าร้อยละ 50.00' },
          { score: 0, label: 'ไม่ถูกต้อง' },
        ],
      },
      { code: '4.1.4', label: 'จำนวนเรื่องที่ประชาชนยื่นคำร้องขอไกล่เกลี่ยข้อพิพาท', maxScore: 2, options: opt3('จำนวนมากกว่า 10 เรื่องต่อปี', 'จำนวนน้อยกว่า 10 เรื่องต่อปี', 'ไม่มี') },
      { code: '4.1.5', label: 'การใช้งานระบบสารสนเทศกลางสำหรับการไกล่เกลี่ยข้อพิพาท', maxScore: 2, options: opt3('ใช้รับคำร้องขอไกล่เกลี่ยฯ และจัดทำบันทึกข้อตกลงฯ', 'ใช้รับคำร้องขอไกล่เกลี่ยฯ อย่างเดียว', 'ไม่มีการใช้งานระบบสารสนเทศกลาง') },
    ],
  },
  {
    id: 'ann-4-2',
    title: 'ด้านที่ 4.2 การอำนวยความยุติธรรมและลดความเหลื่อมล้ำ (น้ำหนัก 10 คะแนน)',
    weight: 10,
    indicators: [
      { code: '4.2.1', label: 'การจัดกิจกรรมให้ความรู้ทางกฎหมาย การเฝ้าระวังและป้องกันปัญหา', maxScore: 2, options: opt3('จัดหรือร่วมกิจกรรมฯ มากกว่า 1 ครั้ง', 'จัดหรือร่วมกิจกรรมฯ 1 ครั้ง', 'ไม่มีการจัดหรือร่วมกิจกรรมฯ') },
      { code: '4.2.2', label: 'มีการประชาสัมพันธ์ข้อมูลข่าวสารให้ส่วนราชการและประชาชนทั่วไปทราบ', maxScore: 2, options: opt3('ประชาสัมพันธ์ให้ทราบทั่วไปมากกว่า 1 ช่องทาง', 'ประชาสัมพันธ์ให้ทราบทั่วไป 1 ช่องทาง', 'ไม่มีการประชาสัมพันธ์ให้ทราบทั่วไป') },
    ],
  },
  {
    id: 'ann-4-3',
    title: 'ด้านที่ 4.3 มาตรฐานการให้บริการ (น้ำหนัก 10 คะแนน)',
    weight: 10,
    indicators: [
      { code: '4.3.1', label: 'การจัดเก็บข้อมูลประชาชนผู้มารับบริการและการจัดหมวดหมู่แฟ้มเอกสาร', maxScore: 2, options: opt3('จัดเก็บข้อมูลผู้มารับบริการทุกงานบริการ', 'จัดเก็บข้อมูลผู้มารับบริการบางงานบริการ', 'ไม่มีการจัดเก็บข้อมูลผู้มารับบริการ') },
      { code: '4.3.2', label: 'มีคู่มือการปฏิบัติงาน หรือเอกสารเผยแพร่งานบริการ', maxScore: 2, options: opt3('มีคู่มือหรือเอกสารเผยแพร่ทุกงานบริการ', 'มีคู่มือหรือเอกสารเผยแพร่บางงานบริการ', 'ไม่มีคู่มือหรือเอกสารเผยแพร่') },
      { code: '4.3.3', label: 'มีผังขั้นตอนการไกล่เกลี่ยข้อพิพาทแสดงแก่ผู้รับบริการ', maxScore: 2, options: opt3('มีผังขั้นตอนแสดงครบทุกขั้นตอน', 'มีผังขั้นตอนแสดงบางขั้นตอน', 'ไม่มีผังขั้นตอนแสดง') },
      { code: '4.3.4', label: 'มีการประเมินความพึงพอใจของผู้รับบริการ', maxScore: 2, options: opt3('ประเมินความพึงพอใจทุกงานบริการ', 'ประเมินความพึงพอใจบางงานบริการ', 'ไม่มีการประเมินความพึงพอใจ') },
      { code: '4.3.5', label: 'มีช่องทางให้ประชาชนสามารถติดต่อได้เมื่อต้องการ', maxScore: 2, options: opt3('มีช่องทางติดต่อได้มากกว่า 1 ช่องทาง', 'มีช่องทางติดต่อได้ 1 ช่องทาง', 'ไม่มีช่องทางให้ประชาชนติดต่อ') },
    ],
  },
];
