import type { CenterCommittee, MasterCenter } from '@/types/staffCenters';

export interface IndicatorDef {
  code: string;
  label: string;
}

export interface DomainDef {
  id: string;
  title: string;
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

/** 4 ตำแหน่งหลักที่ห้ามดำรงตำแหน่งซ้ำข้ามศูนย์ */
export function isCoreExecutiveRole(role?: string | null): boolean {
  const r = (role || '').trim();
  if (!r || r.includes('ที่ปรึกษา') || r.includes('ผู้ช่วย') || r.includes('หมดวาระ')) return false;
  return (
    r.includes('ประธาน') ||
    r.includes('รองประธาน') ||
    r.includes('เหรัญญิก') ||
    r.includes('เลขานุการ')
  );
}

/** ไม่นับรวมในโควตา 15 คน (หมดวาระ หรือ ที่ปรึกษา) */
export function isExcludedFromQuota15(role?: string | null, termStatus?: string | null): boolean {
  if (termStatus === 'expired') return true;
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

export function checkCenterReadiness(center: MasterCenter, committees: CenterCommittee[]) {
  const hasAddress = Boolean(center.province?.trim() && center.district?.trim() && center.subdistrict?.trim());
  const activeMembers = committees.filter((c) => !isExcludedFromQuota15(c.committee_role, c.term_status));
  const activeCount = activeMembers.length;
  const withinQuota = activeCount > 0 && activeCount <= 15;

  const buckets = new Set(activeMembers.map((c) => getRoleBucket(c.committee_role)));
  const missingRoles: string[] = [];
  if (!buckets.has('president')) missingRoles.push('ประธานคณะทำงาน');
  if (!buckets.has('vice')) missingRoles.push('รองประธานคณะทำงาน');
  if (!buckets.has('treasurer')) missingRoles.push('คณะทำงานและเหรัญญิก');
  if (!buckets.has('secretary')) missingRoles.push('คณะทำงานและเลขานุการ');
  if (!buckets.has('member')) missingRoles.push('คณะทำงาน');

  const hasAll5Roles = missingRoles.length === 0;
  return {
    hasAddress,
    activeCount,
    withinQuota,
    hasAll5Roles,
    missingRoles,
    isReady: hasAddress && withinQuota && hasAll5Roles,
  };
}

/** (1) มาตรฐานสำหรับตรวจก่อนขึ้นทะเบียนศูนย์ฯ (3 ด้าน 8 ตัวชี้วัด) - ประกาศนายทะเบียน 1 เม.ย. 2567 */
export const ESTABLISHMENT_DOMAINS: DomainDef[] = [
  {
    id: 'est-1',
    title: 'ด้านที่ 1 โครงสร้างเชิงกายภาพ',
    indicators: [
      { code: '1.1', label: 'มีสำนักงานที่ตั้ง' },
      { code: '1.2', label: 'มีการจัดทำผังโครงสร้าง หรือรายชื่อคณะทำงานศูนย์ไกล่เกลี่ยข้อพิพาท' },
      { code: '1.3', label: 'มีสถานที่จัดไว้สำหรับการจัดกระบวนการไกล่เกลี่ยข้อพิพาท' },
      { code: '1.4', label: 'มีอุปกรณ์สำนักงานพร้อมสำหรับการให้บริการผู้มาขอรับบริการ' },
    ],
  },
  {
    id: 'est-2',
    title: 'ด้านที่ 2 บุคลากร',
    indicators: [
      { code: '2.1', label: 'มีคณะทำงานประจำศูนย์ไกล่เกลี่ยข้อพิพาท' },
      { code: '2.2', label: 'มีผู้ทำหน้าที่ไกล่เกลี่ยข้อพิพาทประจำศูนย์ไกล่เกลี่ยข้อพิพาท' },
    ],
  },
  {
    id: 'est-3',
    title: 'ด้านที่ 3 การบริหารจัดการ',
    indicators: [
      { code: '3.1', label: 'มีการประชุมคัดเลือกคณะทำงานศูนย์ไกล่เกลี่ยข้อพิพาท โดยมีการบันทึกการประชุม ภาพถ่าย เอกสารลงทะเบียน' },
      { code: '3.2', label: 'มีรายงานผลการประชุมคณะทำงานศูนย์ไกล่เกลี่ยข้อพิพาท' },
    ],
  },
];

/** (2) มาตรฐานสำหรับประเมินศูนย์ฯ ที่ขึ้นทะเบียน (4 ด้าน 28 ตัวชี้วัด) - ประกาศนายทะเบียน 1 เม.ย. 2567 */
export const ANNUAL_DOMAINS: DomainDef[] = [
  {
    id: 'ann-1',
    title: 'ด้านที่ 1 โครงสร้างเชิงกายภาพ',
    indicators: [
      { code: '1.1', label: 'มีสำนักงานที่ตั้ง' },
      { code: '1.2', label: 'มีป้ายศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ติดไว้ ณ ที่ตั้ง' },
      { code: '1.3', label: 'มีการติดประกาศคำสั่งจัดตั้งศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน' },
      { code: '1.4', label: 'มีการจัดทำผังโครงสร้าง หรือรายชื่อคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน' },
      { code: '1.5', label: 'มีสถานที่จัดไว้สำหรับการจัดกระบวนการไกล่เกลี่ยข้อพิพาท' },
      { code: '1.6', label: 'มีอุปกรณ์สำนักงานพร้อมสำหรับการให้บริการผู้มาขอรับบริการ' },
    ],
  },
  {
    id: 'ann-2',
    title: 'ด้านที่ 2 บุคลากร',
    indicators: [
      { code: '2.1', label: 'มีคำสั่งแต่งตั้งคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน' },
      { code: '2.2', label: 'มีคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน' },
      { code: '2.3', label: 'มีผู้ทำหน้าที่ไกล่เกลี่ยข้อพิพาทประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน' },
    ],
  },
  {
    id: 'ann-3',
    title: 'ด้านที่ 3 การบริหารจัดการ',
    indicators: [
      { code: '3.1.1', label: 'ระบบข้อมูล: มีบัญชีผู้ไกล่เกลี่ยในพื้นที่' },
      { code: '3.1.2', label: 'ระบบข้อมูล: มีการเก็บข้อมูลผลการปฏิบัติงานของผู้ไกล่เกลี่ยและคณะทำงานบริหารประจำศูนย์ฯ' },
      { code: '3.1.3', label: 'ระบบข้อมูล: สรุปผลและรายงานผลการดำเนินงานทุกเดือน' },
      { code: '3.2.1', label: 'การพัฒนาระบบงาน: มีการประชุมคณะทำงานบริหารประจำศูนย์ฯ โดยมีการบันทึกการประชุม ภาพถ่าย เอกสารลงทะเบียน' },
      { code: '3.2.2', label: 'การพัฒนาระบบงาน: มีรายงานผลการประชุมคณะทำงานบริหารประจำศูนย์ฯ' },
      { code: '3.2.3', label: 'การพัฒนาระบบงาน: มีแผนดำเนินงานประจำปี' },
      { code: '3.2.4', label: 'การพัฒนาระบบงาน: มีสรุปผลการดำเนินงานและการใช้จ่ายงบประมาณเก็บไว้ประจำศูนย์ฯ' },
    ],
  },
  {
    id: 'ann-4',
    title: 'ด้านที่ 4 งานบริการ',
    indicators: [
      { code: '4.1.1', label: 'การไกล่เกลี่ยข้อพิพาท: การจัดกระบวนการไกล่เกลี่ยแล้วเสร็จภายในกำหนด' },
      { code: '4.1.2', label: 'การไกล่เกลี่ยข้อพิพาท: ความขัดแย้งยุติได้' },
      { code: '4.1.3', label: 'การไกล่เกลี่ยข้อพิพาท: มีการจัดทำบันทึกข้อตกลงระงับข้อพิพาทตาม พ.ร.บ. การไกล่เกลี่ยข้อพิพาท พ.ศ. 2562' },
      { code: '4.1.4', label: 'การไกล่เกลี่ยข้อพิพาท: จำนวนเรื่องที่ประชาชนยื่นคำร้องขอไกล่เกลี่ยข้อพิพาท' },
      { code: '4.1.5', label: 'การไกล่เกลี่ยข้อพิพาท: การใช้งานระบบสารสนเทศกลางสำหรับการไกล่เกลี่ยข้อพิพาท' },
      { code: '4.2.1', label: 'การอำนวยความยุติธรรมฯ: การจัดกิจกรรมให้ความรู้ทางกฎหมาย การเฝ้าระวังและป้องกันปัญหา' },
      { code: '4.2.2', label: 'การอำนวยความยุติธรรมฯ: มีการประชาสัมพันธ์ข้อมูลข่าวสารให้ส่วนราชการและประชาชนทั่วไปทราบ' },
      { code: '4.3.1', label: 'มาตรฐานการให้บริการ: การจัดเก็บข้อมูลประชาชนผู้มารับบริการและการจัดหมวดหมู่แฟ้มเอกสารของศูนย์ฯ' },
      { code: '4.3.2', label: 'มาตรฐานการให้บริการ: มีคู่มือการปฏิบัติงาน หรือเอกสารเผยแพร่งานบริการ' },
      { code: '4.3.3', label: 'มาตรฐานการให้บริการ: มีผังขั้นตอนการไกล่เกลี่ยข้อพิพาทแสดงแก่ผู้รับบริการ' },
      { code: '4.3.4', label: 'มาตรฐานการให้บริการ: มีการประเมินความพึงพอใจของผู้รับบริการ' },
      { code: '4.3.5', label: 'มาตรฐานการให้บริการ: มีช่องทางให้ประชาชนสามารถติดต่อได้เมื่อต้องการขอรับบริการ' },
    ],
  },
];
