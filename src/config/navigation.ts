import {
  LayoutDashboard,
  Scale,
  HandCoins,
  Users,
  CalendarRange,
  Megaphone,
  GraduationCap,
  Wallet,
  BookOpenCheck,
  Award,
  ClipboardCheck,
  Building2,
  UserCheck,
  FileCheck2,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  adminOrSubadminOnly?: boolean;
  adminOnly?: boolean;
  description?: string;
}

export interface NavSection {
  heading: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    heading: 'ภาพรวมและติดตามงาน',
    items: [
      {
        label: 'หน้าหลักภาพรวม',
        href: '/dashboard',
        icon: LayoutDashboard,
        description: 'สรุปผลงานประจำเดือนและสถานะศูนย์',
      },
      {
        label: 'ติดตามการส่งรายงาน',
        href: '/dashboard/tracking',
        icon: ClipboardCheck,
        adminOrSubadminOnly: true,
        description: 'ตรวจสอบศูนย์ที่ส่งแล้ว แจ้งไม่มีผลงาน และค้างส่ง',
      },
    ],
  },
  {
    heading: 'รายงานผลการไกล่เกลี่ย',
    items: [
      {
        label: 'คดีตาม พ.ร.บ. 2562',
        href: '/dashboard/ems-reports',
        icon: Scale,
        description: 'บันทึกคำร้อง ข้อพิพาทแพ่ง/อาญา และทุนทรัพย์',
      },
      {
        label: 'ข้อพิพาทกฎหมายอื่น',
        href: '/dashboard/other-laws',
        icon: BookOpenCheck,
        description: 'การให้คำแนะนำและประสานส่งต่อหน่วยงาน',
      },
    ],
  },
  {
    heading: 'งานบริหารศูนย์และกิจกรรม',
    items: [
      {
        label: 'การประชุมคณะทำงาน',
        href: '/dashboard/meetings',
        icon: Users,
        description: 'รายงานด่วน 1 นาที หรือสร้าง QR Code และวาระประชุม',
      },
      {
        label: 'กิจกรรมลงพื้นที่',
        href: '/dashboard/activities',
        icon: Megaphone,
        description: 'รายงานกิจกรรมเผยแพร่ความรู้และประชาสัมพันธ์',
      },
      {
        label: 'การอบรมพัฒนาศักยภาพ',
        href: '/dashboard/trainings',
        icon: GraduationCap,
        description: 'ประวัติการอบรมพร้อมระบบสแกนใบเกียรติบัตร',
      },
      {
        label: 'แผนดำเนินงานรายปี',
        href: '/dashboard/plans',
        icon: CalendarRange,
        description: 'แผนปฏิบัติการและตารางเวลาดำเนินงาน',
      },
      {
        label: 'ทำเนียบคณะทำงานฯ',
        href: '/dashboard/committee',
        icon: Users,
        description: 'รายชื่อคณะทำงานบริหารประจำศูนย์และอัปเดตเลขบัตรประชาชน',
      },
    ],
  },
  {
    heading: 'งบประมาณและมาตรฐานศูนย์',
    items: [
      {
        label: 'ขอเงินกองทุนยุติธรรม',
        href: '/dashboard/justice-fund',
        icon: HandCoins,
        description: 'ยื่นคำขอ กทย.4 และสร้างไฟล์เอกสารราชการ 7 ฉบับ',
      },
      {
        label: 'งบประมาณโครงการอื่น',
        href: '/dashboard/budgets',
        icon: Wallet,
        description: 'คุมวงเงินอนุมัติ เบิกจ่ายจริง และคืนเงินเหลือจ่าย',
      },
      {
        label: 'ประกวดองค์กรต้นแบบ',
        href: '/dashboard/assessment',
        icon: Award,
        description: 'ตรวจสอบสิทธิ์เกรด A และประเมินตนเอง 16 ข้อ',
      },
    ],
  },
];


export const STAFF_NAV_SECTIONS: NavSection[] = [
  {
    heading: 'งานทะเบียนศูนย์ (เจ้าหน้าที่)',
    items: [
      {
        label: 'ทะเบียนศูนย์ไกล่เกลี่ยฯ',
        href: '/staff-centers',
        icon: Building2,
        adminOrSubadminOnly: true,
        description: 'ขึ้นทะเบียนศูนย์ใหม่ แก้ไขที่ตั้ง คำสั่งตั้ง/ยุบศูนย์ และออกรหัสเข้าใช้งาน',
      },
      {
        label: 'คณะทำงานบริหารประจำศูนย์',
        href: '/staff-centers/committees',
        icon: UserCheck,
        adminOrSubadminOnly: true,
        description: 'ค้นหาและตรวจสอบรายชื่อคณะทำงาน วาระ และประวัติการอบรม',
      },
      {
        label: 'ผลตรวจตั้งและประเมินประจำปี',
        href: '/staff-centers/assessments',
        icon: FileCheck2,
        adminOrSubadminOnly: true,
        description: 'บันทึกผลตรวจประเมินเพื่อตั้งศูนย์ และผลประเมินมาตรฐานประจำปี',
      },
      {
        label: 'ตั้งค่าเกณฑ์และตัวเลือกทะเบียน',
        href: '/staff-centers/settings',
        icon: SlidersHorizontal,
        adminOrSubadminOnly: true,
        description: 'ปรับตัวเลือกสถานที่ โควตา เกณฑ์ประเมิน และตรวจสอบการเชื่อมระบบ All KSR',
      },
    ],
  },
];
