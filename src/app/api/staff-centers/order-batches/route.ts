import { NextRequest, NextResponse } from 'next/server';
import { canAccessProvince, requireRegistryStaff } from '@/lib/serverAuthGuard';

import type { OrderBatchType } from '@/types/staffCenters';

const READY_CENTER_COLS =
  'id, center_code, name, owner_ref_code, venue_type, organization_type, address_no, moo, village_or_building, road_soi, province, district, subdistrict, postcode, phone, status, draft_registration_batch_id, draft_amendment_batch_id, draft_extension_batch_id, draft_termination_batch_id, has_pending_amendment, pending_amendment_data, has_pending_extension, pending_extension_data, has_pending_termination, pending_termination_data, termination_order_no';

const VALID_TYPES = new Set<OrderBatchType>(['establishment', 'amendment', 'extension', 'termination']);

const BATCH_FK_MAP: Record<OrderBatchType, string> = {
  establishment: 'draft_registration_batch_id',
  amendment: 'draft_amendment_batch_id',
  extension: 'draft_extension_batch_id',
  termination: 'draft_termination_batch_id',
};

function parseBatchType(raw: string | null | undefined): OrderBatchType {
  if (raw && VALID_TYPES.has(raw as OrderBatchType)) return raw as OrderBatchType;
  return 'establishment';
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const sp = req.nextUrl.searchParams;
    const batchType = parseBatchType(sp.get('type'));
    const rawProvince = (sp.get('province') || '').trim();
    const effectiveProvince = profile.role === 'subadmin' ? profile.province || '' : rawProvince;

    const { data: openBatches, error: bErr } = await admin
      .from('mediation_order_batches')
      .select('id, batch_type, title, batch_status, batch_no, batch_year, order_no, order_year, signed_date, pdf_url, notes, created_by_name, created_at')
      .eq('batch_type', batchType)
      .in('batch_status', ['draft', 'submitted'])
      .order('created_at', { ascending: true });
    if (bErr) throw bErr;

    let cq = admin.from('mediation_centers').select(READY_CENTER_COLS).order('province', { ascending: true }).order('center_code', { ascending: true }).limit(1000);
    if (batchType === 'establishment') {
      cq = cq
        .in('status', ['พร้อมขึ้นทะเบียน', 'พร้อมจัดตั้ง'])
        .eq('has_qualification', true)
        .eq('is_score_passed', true)
        .not('committee_verified_at', 'is', null)
        .or('termination_order_no.is.null,termination_order_no.eq.,termination_order_no.like.-%');
    } else if (batchType === 'amendment') {
      cq = cq
        .eq('has_pending_amendment', true)
        .neq('status', 'ยุติ')
        .or('termination_order_no.is.null,termination_order_no.eq.,termination_order_no.like.-%');
    } else if (batchType === 'extension') {
      cq = cq
        .eq('has_pending_extension', true)
        .neq('status', 'ยุติ')
        .or('termination_order_no.is.null,termination_order_no.eq.,termination_order_no.like.-%');
    } else {
      cq = cq
        .eq('has_pending_termination', true)
        .neq('status', 'ยุติ')
        .or('termination_order_no.is.null,termination_order_no.eq.,termination_order_no.like.-%');
    }
    if (effectiveProvince) cq = cq.eq('province', effectiveProvince);

    const { data: centers, error: cErr } = await cq;
    if (cErr) throw cErr;

    // สำหรับคิวต่อวาระ ดึงวันครบวาระเดิมของแต่ละศูนย์เพื่อใช้คำนวณวันที่มีผล (วันถัดจากวันครบวาระเดิม) อัตโนมัติรายศูนย์
    const termEndByCenter = new Map<string, string>();
    if (batchType === 'extension' && centers && centers.length > 0) {
      const cIds = centers.map((c) => c.id);
      const { data: cmTerms } = await admin
        .from('mediation_center_committees')
        .select('center_id, term_end_date')
        .in('center_id', cIds)
        .neq('term_status', 'deleted')
        .neq('term_status', 'expired')
        .not('term_end_date', 'is', null);
      for (const row of cmTerms || []) {
        const cid = row.center_id as string;
        const dt = String(row.term_end_date || '');
        if (!cid || !dt) continue;
        const prev = termEndByCenter.get(cid);
        if (!prev || dt < prev) termEndByCenter.set(cid, dt);
      }
    }

    const fkCol = BATCH_FK_MAP[batchType];
    const openIds = new Set((openBatches || []).map((b) => b.id));
    const grouped = new Map<string, any[]>();
    const unassigned: any[] = [];

    for (const rawCenter of centers || []) {
      const c =
        batchType === 'extension'
          ? { ...rawCenter, current_term_end_date: termEndByCenter.get(rawCenter.id) || null }
          : rawCenter;
      const bid = (c as Record<string, any>)[fkCol] as string | null;
      if (bid && openIds.has(bid)) {
        const arr = grouped.get(bid) || [];
        arr.push(c);
        grouped.set(bid, arr);
      } else {
        unassigned.push(c);
      }
    }

    const batches = (openBatches || []).map((b) => ({
      ...b,
      centers: grouped.get(b.id) || [],
    }));

    return NextResponse.json({ batches, unassigned });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'โหลดข้อมูลชุดเสนอลงนามไม่สำเร็จ' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      action?: 'create' | 'add_centers' | 'remove_center' | 'update_status' | 'delete_batch';
      batchType?: OrderBatchType;
      batchId?: string;
      title?: string;
      notes?: string;
      batchStatus?: 'draft' | 'submitted';
      centerId?: string;
      centerIds?: string[];
    };

    const nowIso = new Date().toISOString();

    if (body.action === 'create') {
      const batchType = parseBatchType(body.batchType);
      const title = String(body.title || '').trim();
      if (!title) return NextResponse.json({ error: 'กรุณาระบุชื่อชุดเสนอลงนาม' }, { status: 400 });

      const { data: created, error: insErr } = await admin
        .from('mediation_order_batches')
        .insert([
          {
            batch_type: batchType,
            title,
            batch_status: 'draft',
            notes: body.notes?.trim() || null,
            created_by: profile.id,
            created_by_name: profile.name || profile.unit_code || profile.email,
            updated_at: nowIso,
          },
        ])
        .select('id, batch_type, title, batch_status')
        .single();
      if (insErr || !created) throw insErr || new Error('สร้างชุดไม่สำเร็จ');

      const centerIds = Array.isArray(body.centerIds) ? body.centerIds.filter(Boolean) : [];
      if (centerIds.length > 0) {
        const fkCol = BATCH_FK_MAP[batchType];
        const { data: targets } = await admin.from('mediation_centers').select('id, province').in('id', centerIds);
        for (const t of targets || []) {
          if (!canAccessProvince(profile, t.province)) {
            return NextResponse.json({ error: `ไม่มีสิทธิ์จัดการศูนย์ข้ามจังหวัด (${t.province})` }, { status: 403 });
          }
        }
        await admin
          .from('mediation_centers')
          .update({ [fkCol]: created.id, updated_at: nowIso })
          .in('id', centerIds)
          .is(fkCol, null);
      }
      return NextResponse.json({ ok: true, batch: created });
    }

    if (!body.batchId) return NextResponse.json({ error: 'ไม่พบรหัสชุดเสนอลงนาม' }, { status: 400 });

    const { data: batch, error: bErr } = await admin
      .from('mediation_order_batches')
      .select('id, batch_type, batch_status, title')
      .eq('id', body.batchId)
      .single();
    if (bErr || !batch) return NextResponse.json({ error: 'ไม่พบชุดเสนอลงนามที่เลือก' }, { status: 404 });

    const fkCol = BATCH_FK_MAP[parseBatchType(batch.batch_type)];

    if (body.action === 'add_centers') {
      if (batch.batch_status !== 'draft') {
        return NextResponse.json(
          { error: 'ชุดนี้ส่งแฟ้มเสนอลงนามแล้ว กรุณาปลดกลับเป็นกำลังจัดชุดก่อนเพิ่มศูนย์' },
          { status: 409 }
        );
      }
      const centerIds = Array.isArray(body.centerIds) ? body.centerIds.filter(Boolean) : [];
      if (centerIds.length === 0) return NextResponse.json({ error: 'กรุณาเลือกศูนย์อย่างน้อย 1 ศูนย์' }, { status: 400 });

      const { data: targets } = await admin.from('mediation_centers').select('id, province').in('id', centerIds);
      for (const t of targets || []) {
        if (!canAccessProvince(profile, t.province)) {
          return NextResponse.json({ error: `ไม่มีสิทธิ์จัดการศูนย์ข้ามจังหวัด (${t.province})` }, { status: 403 });
        }
      }

      const { error: uErr } = await admin
        .from('mediation_centers')
        .update({ [fkCol]: batch.id, updated_at: nowIso })
        .in('id', centerIds)
        .is(fkCol, null);
      if (uErr) throw uErr;

      return NextResponse.json({ ok: true });
    }

    if (body.action === 'remove_center') {
      if (batch.batch_status === 'signed') {
        return NextResponse.json({ error: 'ชุดนี้ลงนามปิดคำสั่งไปแล้ว ไม่สามารถนำศูนย์ออกได้' }, { status: 409 });
      }
      if (!body.centerId) return NextResponse.json({ error: 'ไม่พบรหัสศูนย์' }, { status: 400 });
      const { error: rErr } = await admin
        .from('mediation_centers')
        .update({ [fkCol]: null, updated_at: nowIso })
        .eq('id', body.centerId)
        .eq(fkCol, batch.id);
      if (rErr) throw rErr;
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'update_status') {
      const nextStatus = body.batchStatus === 'submitted' ? 'submitted' : 'draft';
      const { error: sErr } = await admin
        .from('mediation_order_batches')
        .update({
          batch_status: nextStatus,
          ...(body.title?.trim() ? { title: body.title.trim() } : {}),
          ...(typeof body.notes === 'string' ? { notes: body.notes.trim() || null } : {}),
          updated_at: nowIso,
        })
        .eq('id', batch.id);
      if (sErr) throw sErr;
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'delete_batch') {
      if (batch.batch_status === 'signed') {
        return NextResponse.json({ error: 'ชุดนี้ลงนามปิดคำสั่งไปแล้ว ไม่สามารถยกเลิกได้' }, { status: 409 });
      }
      await admin.from('mediation_centers').update({ [fkCol]: null, updated_at: nowIso }).eq(fkCol, batch.id);
      await admin.from('mediation_order_batches').update({ batch_status: 'cancelled', updated_at: nowIso }).eq('id', batch.id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'ไม่รองรับคำสั่งนี้' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'จัดการชุดเสนอลงนามไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
