import { supabase } from '@/lib/supabase';
import type { CenterCommittee, MasterCenter } from '@/types/staffCenters';
import {
  applyCenterStatusFilter,
  applyCommitteeFilters,
  sanitizeSearchTerm,
  type CenterListStatusFilter,
  type CommitteeTermStatusFilter,
} from '@/services/staffCentersService';

const EXPORT_BATCH_SIZE = 1000;
const MAX_EXPORT_ROWS = 50000;

/**
 * ดึงรายชื่อศูนย์ทั้งหมดตามเงื่อนไขแบบแบ่งหน้าทีละ 1,000 แถว
 * แก้ปัญหา PostgREST ตัดผลลัพธ์ที่ 1,000 แถวเมื่อส่งออก CSV
 */
export async function fetchAllMasterCentersForExport(opts: {
  search?: string;
  province?: string;
  statusFilter?: CenterListStatusFilter;
  typeFilter?: string;
  onProgress?: (loaded: number) => void;
}): Promise<MasterCenter[]> {
  const all: MasterCenter[] = [];
  let offset = 0;

  while (offset < MAX_EXPORT_ROWS) {
    let q = supabase
      .from('mediation_centers')
      .select(
        'id, center_code, owner_ref_code, name, province, district, subdistrict, phone, status, order_no, order_year, termination_order_no, termination_order_year'
      );
    const term = sanitizeSearchTerm(opts.search);
    if (term) {
      q = q.or(
        `name.ilike.%${term}%,center_code.ilike.%${term}%,subdistrict.ilike.%${term}%,district.ilike.%${term}%,province.ilike.%${term}%,order_no.ilike.%${term}%`
      );
    }
    if (opts.province) q = q.eq('province', opts.province);
    q = applyCenterStatusFilter(q, opts.statusFilter);
    if (opts.typeFilter) q = q.ilike('center_type_current', `%${opts.typeFilter}%`);

    const { data, error } = await q
      .order('province', { ascending: true })
      .order('center_code', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + EXPORT_BATCH_SIZE - 1);

    if (error) throw error;
    const batch = (data as MasterCenter[]) || [];
    if (batch.length === 0) break;
    all.push(...batch);
    opts.onProgress?.(all.length);
    if (batch.length < EXPORT_BATCH_SIZE) break;
    offset += EXPORT_BATCH_SIZE;
  }

  return all;
}

/**
 * ดึงรายชื่อคณะทำงานทั้งหมดตามเงื่อนไขแบบแบ่งหน้าทีละ 1,000 แถว
 * รองรับการส่งออกครบทุกแถวแม้มีจำนวนเกิน 30,000 รายชื่อ (ไม่ดึง citizen_id ตามหลัก PDPA)
 */
export async function fetchAllCommitteesForExport(opts: {
  province?: string;
  trainedOnly?: boolean;
  termStatus?: CommitteeTermStatusFilter;
  search?: string;
  onProgress?: (loaded: number) => void;
}): Promise<CenterCommittee[]> {
  const all: CenterCommittee[] = [];
  let offset = 0;

  while (offset < MAX_EXPORT_ROWS) {
    const q = applyCommitteeFilters(
      supabase
        .from('mediation_center_committees')
        .select(
          'id, title, first_name, last_name, committee_role, term_status, term_end_date, extension_order_no, extension_order_year, district, province, phone, training_batch, certificate_no'
        ),
      opts
    );

    const { data, error } = await q
      .order('province', { ascending: true })
      .order('first_name', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + EXPORT_BATCH_SIZE - 1);

    if (error) throw error;
    const batch = (data as CenterCommittee[]) || [];
    if (batch.length === 0) break;
    all.push(...batch);
    opts.onProgress?.(all.length);
    if (batch.length < EXPORT_BATCH_SIZE) break;
    offset += EXPORT_BATCH_SIZE;
  }

  return all;
}
