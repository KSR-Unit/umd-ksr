export type UserRole = 'user' | 'subadmin' | 'admin';
export type TrainingViewMode = 'admin' | 'subadmin' | 'president' | 'member';

export interface UserProfile {
  id: string;
  unit_code: string;
  center_code?: string | null;
  legacy_center_key?: string | null;
  email: string;
  role: UserRole;
  status: 'เปิด' | 'ปิด';
  name: string | null;
  province: string | null;
  district: string | null;
  subdistrict: string | null;
  phone: string | null;
  avatar_url?: string | null;
  chairman_national_id?: string | null;
  central_group?: string | null;
  can_manage_registry?: boolean;
  trainingViewMode?: TrainingViewMode;
  trainingMemberRole?: string;
  trainingReporterName?: string;
  pdpa_accepted_at?: string | null;
  pdpa_accepted_version?: string | null;
}

export function canUserManageRegistry(profile: UserProfile | null | undefined): boolean {
  if (!profile) return false;
  if (profile.can_manage_registry === true) return true;
  if (profile.role === 'admin' && !profile.central_group) return true;
  if ((profile.central_group || '').includes('กลุ่มงานสนับสนุนศูนย์')) return true;
  return false;
}

export function canUserManageAward(profile: UserProfile | null | undefined): boolean {
  if (!profile || profile.status === 'ปิด' || profile.role !== 'admin') return false;
  const grp = String(profile.central_group || '').trim();
  return (
    !grp ||
    grp.includes('กองส่งเสริมการระงับข้อพิพาท') ||
    grp.includes('กลุ่มงานพัฒนา') ||
    grp.includes('พัฒนาระบบ') ||
    String(profile.unit_code || '').toUpperCase() === 'ADMIN'
  );
}

export function isSuperAdminProfile(profile: UserProfile | null | undefined): boolean {
  if (!profile || profile.role !== 'admin') return false;
  const email = (profile.email || '').trim().toLowerCase();
  const unit = (profile.unit_code || '').trim().toUpperCase();
  const name = profile.name || '';
  return (
    !profile.central_group ||
    unit === 'ADMIN' ||
    email === 'rlpd888rlpd@gmail.com' ||
    email === 'admin@rlpd.go.th' ||
    name.includes('Super Admin') ||
    name.includes('ผู้ดูแลระบบสูงสุด')
  );
}

export interface DashboardSummary {
  counts: {
    meetings: number;
    plans: number;
    activities: number;
    trainings: number;
    budgets: number;
    emsReports: number;
    otherLaws: number;
  };
  totalBudget: number;
  totalDisputeValue: number;
  mediationResults: {
    success: number;
    fail: number;
    other: number;
  };
  recentItems: RecentActivityItem[];
  targetMonth: number;
  targetYear: number;
  isGracePeriod: boolean;
  myMonthStatus: 'green' | 'yellow' | 'red';
  zeroReportInfo: {
    reporter_name: string;
    reporter_position: string;
    reporter_phone: string;
    created_at: string;
  } | null;
}

export interface RecentActivityItem {
  id: string;
  categoryLabel: string;
  title: string;
  dateDisplay: string;
  timestamp: number;
  badgeClass: string;
}

export interface CenterTrackingItem {
  id: string;
  unit_code: string;
  name: string;
  province: string;
  district: string;
  subdistrict: string;
  phone: string;
  status: 'green' | 'yellow' | 'red';
  reportCount: number;
  zeroInfo?: {
    reporter_name: string;
    reporter_position: string;
    reporter_phone: string;
    created_at: string;
  } | null;
}

export type FieldType =
  | 'text'
  | 'tel'
  | 'number'
  | 'date'
  | 'textarea'
  | 'select'
  | 'radio'
  | 'datalist'
  | 'file';

export interface ModuleFieldSchema {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: { value: string; label: string }[];
  adminOnly?: boolean;
  showWhen?: { field: string; equals: string };
}

export interface ModuleColumnSchema {
  key: string;
  label: string;
  kind?: 'text' | 'date' | 'currency' | 'file' | 'badge';
}

export interface ReportModuleConfig {
  slug: string;
  title: string;
  subtitle: string;
  table: string;
  dateColumn: string;
  fields: ModuleFieldSchema[];
  columns: ModuleColumnSchema[];
  enableCertOcr?: boolean;
}

export interface PlanSubActivity {
  name: string;
  start_date: string;
  end_date: string;
  budget: number;
  owner: string;
  status: 'ยังไม่เริ่ม' | 'กำลังดำเนินการ' | 'เสร็จสิ้น' | 'ล่าช้า';
}

export interface BudgetExpenseItem {
  id?: string;
  category: string;
  description: string;
  estimated_amount: number;
  actual_amount: number;
  receipt_url?: string | null;
}

export interface FundScheduleRow {
  time: string;
  topic: string;
  lecturer: string;
}

export interface FundExpenseRow {
  item: string;
  qty: number;
  multiplier: number;
  price: number;
  total: number;
}

export interface FundReferenceRow {
  name: string;
  position: string;
  office: string;
  contact: string;
}
