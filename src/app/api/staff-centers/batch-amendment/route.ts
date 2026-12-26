import { NextRequest, NextResponse } from 'next/server';
import { isCoreExecutiveRole, isExcludedFromQuota15, isTerminatedCenterRecord } from '@/config/centerStandards';
import { canAccessProvince, requireRegistryStaff, sanitizePostgrestTerm } from '@/lib/serverAuthGuard';
import { recordRegistryAudit } from '@/lib/registryAudit';
import type { PendingAmendmentData, StagedCommitteeChange, StagedNewCommitteeMember } from '@/types/staffCenters';
import { addYearsIsoDate } from '@/utils/registrarDocFormatters';

function isValidThaiCitizenId(cid: string): boolean {
  if (!/^\d{13}$/.test(cid)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(cid[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(cid[12]);
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      action?: 'stage' | 'unstage' | 'commit_batch';
      batchId?: string;
      centerId?: string;
      reason?: string;
      changes?: StagedCommitteeChange[];
      newMembers?: StagedNewCommitteeMember[];
      centerIds?: string[];
      batchNo?: string;
      orderNo?: string;
      orderYear?: string;
      signedDate?: string;
      pdfUrl?: string;
    };

    const { data: settingsRow } = await admin
      .from('mediation_registry_settings')
      .select('committee_quota, default_term_years')
      .eq('id', 1)
      .maybeSingle();
    const maxQuota = Number(settingsRow?.committee_quota) > 0 ? Number(settingsRow?.committee_quota) : 15;
    const rawTerm = Number(settingsRow?.default_term_years);
    const termYears = rawTerm >= 1 ? Math.round(rawTerm) : 3;
    const nowIso = new Date().toISOString();

    if (body.action === 'unstage') {
      if (!body.centerId) return NextResponse.json({ error: 'ไม่พบรหัสศูนย์' }, { status: 400 });
      const { data: center } = await admin.from('mediation_centers').select('id, center_code, province').eq('id', body.centerId).single();
      if (!center) return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์' }, { status: 404 });
      if (!canAccessProvince(profile, center.province)) {
        return NextResponse.json({ error: 'ไม่มีสิทธิ์จัดการศูนย์ข้ามจังหวัด' }, { status: 403 });
      }
      await admin.from('mediation_centers').update({ has_pending_amendment: false, pending_amendment_data: null, updated_at: nowIso }).eq('id', center.id);
      return NextResponse.json({ ok: true });
    }

    if (body.action === 'stage') {
      if (!body.centerId) return NextResponse.json({ error: 'ไม่พบรหัสศูนย์' }, { status: 400 });
      const { data: center } = await admin
        .from('mediation_centers')
        .select('id, center_code, name, province, legacy_rowkey, status, termination_order_no')
        .eq('id', body.centerId)
        .single();
      if (!center) return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์' }, { status: 404 });
      if (!canAccessProvince(profile, center.province)) {
        return NextResponse.json({ error: 'ไม่มีสิทธิ์จัดการศูนย์ข้ามจังหวัด' }, { status: 403 });
      }
      if (isTerminatedCenterRecord(center)) {
        return NextResponse.json({ error: 'ศูนย์นี้ยุติการดำเนินการแล้ว ไม่สามารถยื่นคำขอแก้ไขคณะทำงานได้' }, { status: 403 });
      }

      const changes = Array.isArray(body.changes) ? body.changes : [];
      const newMembers = Array.isArray(body.newMembers) ? body.newMembers : [];
      if (changes.length === 0 && newMembers.length === 0) {
        return NextResponse.json({ error: 'กรุณาปรับเปลี่ยนรายชื่อเดิม หรือเพิ่มรายชื่อแต่งตั้งใหม่อย่างน้อย 1 รายการ' }, { status: 400 });
      }

      for (const nm of newMembers) {
        const cid = String(nm.citizen_id || '').replace(/\D/g, '');
        if (!isValidThaiCitizenId(cid)) {
          return NextResponse.json({ error: `เลขบัตรประชาชนของ ${nm.first_name} ${nm.last_name} ไม่ถูกต้องตามสูตร 13 หลัก` }, { status: 400 });
        }
        if (nm.phone && !/^0\d{9}$/.test(nm.phone.trim())) {
          return NextResponse.json({ error: `เบอร์โทรศัพท์ของ ${nm.first_name} ต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0` }, { status: 400 });
        }
        if (isCoreExecutiveRole(nm.committee_role)) {
          const { data: dups } = await admin
            .from('mediation_center_committees')
            .select('id, center_id, legacy_center_key, committee_role')
            .eq('citizen_id', cid)
            .neq('term_status', 'deleted')
            .neq('term_status', 'expired')
            .limit(10);
          const conflict = (dups || []).find(
            (r) => isCoreExecutiveRole(r.committee_role) && r.center_id !== center.id && r.legacy_center_key !== center.legacy_rowkey
          );
          if (conflict) {
            return NextResponse.json({ error: `${nm.first_name} ${nm.last_name} ดำรงตำแหน่งหลัก "${conflict.committee_role}" อยู่ที่ศูนย์อื่นแล้ว` }, { status: 409 });
          }
        }
      }

      const rowkey = sanitizePostgrestTerm(center.legacy_rowkey) || '__none__';
      const { data: currentMembers } = await admin
        .from('mediation_center_committees')
        .select('id, committee_role, term_status')
        .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey}`)
        .neq('term_status', 'deleted');

      const changeMap = new Map(changes.map((c) => [c.id, c]));
      const activeExisting = (currentMembers || []).filter((m) => {
        const ch = changeMap.get(m.id);
        return !isExcludedFromQuota15(ch ? ch.committee_role : m.committee_role, ch ? ch.term_status : m.term_status);
      }).length;
      const activeNew = newMembers.filter((nm) => !isExcludedFromQuota15(nm.committee_role, 'active')).length;

      if (activeExisting + activeNew > maxQuota) {
        return NextResponse.json(
          { error: `โควตาคณะทำงานหลังแก้ไขรวม ${(activeExisting + activeNew).toLocaleString('th-TH')} คน เกินเพดาน ${maxQuota.toLocaleString('th-TH')} คน` },
          { status: 409 }
        );
      }

      const stagedPayload: PendingAmendmentData = {
        reason: String(body.reason || '').trim(),
        staged_at: nowIso,
        staged_by: profile.id,
        staged_by_name: profile.name || profile.unit_code || profile.email,
        changes,
        new_members: newMembers,
      };

      const { error: stErr } = await admin
        .from('mediation_centers')
        .update({ has_pending_amendment: true, pending_amendment_data: stagedPayload, updated_at: nowIso })
        .eq('id', center.id);
      if (stErr) throw stErr;

      return NextResponse.json({
        ok: true,
        summary: `บันทึกคำขอแก้ไขคณะทำงานของ ${center.center_code} เข้าคิวรอออกคำสั่งเรียบร้อยแล้ว`,
      });
    }

    if (body.action === 'commit_batch') {
      const centerIds = Array.isArray(body.centerIds) ? body.centerIds.filter(Boolean) : [];
      const orderNo = String(body.orderNo || '').trim();
      const orderYear = String(body.orderYear || '').replace(/\D/g, '').slice(0, 4);
      const batchNo = String(body.batchNo || '').trim();
      const signedDate = String(body.signedDate || '').trim() || nowIso.slice(0, 10);

      if (centerIds.length === 0 || !orderNo || orderYear.length !== 4) {
        return NextResponse.json({ error: 'กรุณาเลือกศูนย์และระบุเลขที่คำสั่งแก้ไขกับปี พ.ศ. 4 หลักให้ครบถ้วน' }, { status: 400 });
      }

      const { data: centers } = await admin
        .from('mediation_centers')
        .select('id, center_code, name, province, district, subdistrict, has_pending_amendment, pending_amendment_data')
        .in('id', centerIds)
        .eq('has_pending_amendment', true);

      if (!centers || centers.length === 0) {
        return NextResponse.json({ error: 'ไม่พบศูนย์ที่มีคำขอรอคำสั่งแก้ไขในรายการที่เลือก' }, { status: 404 });
      }

      let totalAffectedMembers = 0;
      for (const c of centers) {
        if (!canAccessProvince(profile, c.province)) {
          return NextResponse.json({ error: `ไม่มีสิทธิ์ออกคำสั่งข้ามจังหวัด (${c.province})` }, { status: 403 });
        }
        const staged = (c.pending_amendment_data || { changes: [], new_members: [], reason: '' }) as PendingAmendmentData;

        // หาวาระสิ้นสุดปัจจุบันของศูนย์เพื่อให้ผู้ที่มาแทนอยู่ในวาระเท่าที่เหลือตามระเบียบ
        const { data: activeTermRow } = await admin
          .from('mediation_center_committees')
          .select('term_end_date')
          .eq('center_id', c.id)
          .neq('term_status', 'deleted')
          .neq('term_status', 'expired')
          .not('term_end_date', 'is', null)
          .order('term_end_date', { ascending: false })
          .limit(1)
          .maybeSingle();
        const alignedTermEnd = activeTermRow?.term_end_date || addYearsIsoDate(signedDate, termYears);

        let centerChangedCount = 0;
        const changedNames: string[] = [];
        const addedNames: string[] = [];
        const expiredNames: string[] = [];

        const { count: prevAmdCount } = await admin
          .from('mediation_center_orders')
          .select('id', { count: 'exact', head: true })
          .eq('center_id', c.id)
          .eq('order_type', 'amendment');
        const nextRoundNo = (prevAmdCount || 0) + 1;

        const chList = staged.changes || [];
        const existMap = new Map<string, any>();
        if (chList.length > 0) {
          const { data: existRows } = await admin
            .from('mediation_center_committees')
            .select('id, title, first_name, last_name, order_history')
            .in('id', chList.map((x) => x.id));
          for (const r of existRows || []) existMap.set(r.id as string, r);
        }

        for (const ch of chList) {
          const prev = existMap.get(ch.id);
          const fullName = prev ? `${prev.title || ''}${prev.first_name} ${prev.last_name}`.trim() : ch.id;
          const prevHist = Array.isArray(prev?.order_history) ? prev.order_history : [];
          const isExp = ch.term_status === 'expired';
          const nextHist = [
            ...prevHist,
            {
              type: 'amendment',
              order_no: orderNo,
              order_year: orderYear,
              signed_date: signedDate,
              role: ch.committee_role,
              status: ch.term_status,
              action: isExp ? 'expired_by_amendment' : 'role_updated',
            },
          ];
          const { error: uErr } = await admin
            .from('mediation_center_committees')
            .update({
              committee_role: ch.committee_role,
              term_status: ch.term_status,
              amendment_order_no: orderNo,
              amendment_order_year: orderYear,
              order_history: nextHist,
              updated_at: nowIso,
            })
            .eq('id', ch.id);
          if (uErr) throw uErr;
          centerChangedCount += 1;
          if (isExp) expiredNames.push(fullName);
          else changedNames.push(fullName);
        }

        if (Array.isArray(staged.new_members) && staged.new_members.length > 0) {
          const inserts = staged.new_members.map((nm) => {
            addedNames.push(`${nm.title || ''}${nm.first_name.trim()} ${nm.last_name.trim()}`.trim());
            return {
              center_id: c.id,
              citizen_id: String(nm.citizen_id || '').replace(/\D/g, ''),
              title: nm.title || null,
              first_name: nm.first_name.trim(),
              last_name: nm.last_name.trim(),
              committee_role: nm.committee_role,
              phone: nm.phone?.trim() || null,
              email: nm.email?.trim() || null,
              social_position: nm.social_position?.trim() || null,
              address_no: nm.address_no?.trim() || null,
              moo: nm.moo?.trim() || null,
              village_or_building: nm.village_or_building?.trim() || null,
              road_soi: nm.road_soi?.trim() || null,
              province: nm.province?.trim() || c.province,
              district: nm.district?.trim() || c.district,
              subdistrict: nm.subdistrict?.trim() || c.subdistrict,
              postcode: nm.postcode?.trim() || null,
              is_trained_mediator: Boolean(nm.is_trained_mediator),
              is_trained_center_committee: Boolean(nm.is_trained_mediator),
              certificate_no: nm.certificate_no?.trim() || null,
              training_batch: nm.training_batch?.trim() || null,
              training_organizer: nm.training_organizer?.trim() || null,
              is_competent: true,
              has_no_imprisonment: true,
              is_verified: true,
              term_status: 'active',
              term_start_date: signedDate,
              term_end_date: alignedTermEnd || null,
              amendment_order_no: orderNo,
              amendment_order_year: orderYear,
              order_history: [
                {
                  type: 'amendment',
                  order_no: orderNo,
                  order_year: orderYear,
                  signed_date: signedDate,
                  effective_start_date: signedDate,
                  effective_end_date: alignedTermEnd || null,
                  role: nm.committee_role,
                  status: 'active',
                  action: 'appointed_by_amendment',
                },
              ],
              updated_at: nowIso,
            };
          });
          const { error: insErr } = await admin.from('mediation_center_committees').insert(inserts);
          if (insErr) throw insErr;
          centerChangedCount += inserts.length;
        }

        // รองรับคิวแก้ไขที่นำเข้าจากเลขติดลบ (คอลัมน์ AJ) ใน Google Sheets เดิม ซึ่งแก้ชื่อบนชีทไว้แล้ว
        if (centerChangedCount === 0) {
          const { data: legacyStamped } = await admin
            .from('mediation_center_committees')
            .update({
              amendment_order_no: orderNo,
              amendment_order_year: orderYear,
              updated_at: nowIso,
            })
            .eq('center_id', c.id)
            .like('amendment_order_no', '-%')
            .select('id');
          centerChangedCount += (legacyStamped || []).length;
        }

        totalAffectedMembers += centerChangedCount;

        const { error: ordErr } = await admin.from('mediation_center_orders').upsert(
          [
            {
              center_id: c.id,
              center_code: c.center_code,
              province: c.province,
              order_type: 'amendment',
              batch_no: batchNo || null,
              order_no: orderNo,
              order_year: orderYear,
              signed_date: signedDate,
              round_no: nextRoundNo,
              source: 'web',
              reason: staged.reason || null,
              summary: `คำสั่งแก้ไขคณะทำงาน (ครั้งที่ ${nextRoundNo}) ที่ ${orderNo}/${orderYear}${batchNo ? ` ชุดที่ ${batchNo}` : ''} (ปรับปรุง ${centerChangedCount.toLocaleString('th-TH')} รายชื่อ)`,
              member_snapshot: { changed: changedNames, added: addedNames, expired: expiredNames },
              pdf_url: body.pdfUrl?.trim() || null,
              affected_count: centerChangedCount,
              created_by: profile.id,
              created_by_name: profile.name || profile.unit_code || profile.email,
            },
          ],
          { onConflict: 'center_id,order_type,order_no,order_year' }
        );
        if (ordErr) throw ordErr;

        await admin
          .from('mediation_centers')
          .update({
            has_pending_amendment: false,
            pending_amendment_data: null,
            draft_amendment_batch_id: null,
            updated_at: nowIso,
          })
          .eq('id', c.id);
      }

      if (body.batchId) {
        await admin
          .from('mediation_order_batches')
          .update({
            batch_status: 'signed',
            batch_no: batchNo || null,
            order_no: orderNo,
            order_year: orderYear,
            signed_date: signedDate,
            pdf_url: body.pdfUrl?.trim() || null,
            updated_at: nowIso,
          })
          .eq('id', body.batchId);
      }

      await recordRegistryAudit(admin, profile, {
        action: 'committee_batch_amendment',
        entityType: 'committee',
        summary: `บันทึกคำสั่งแก้ไขคณะทำงานเป็นชุด ที่ ${orderNo}/${orderYear} รวม ${centers.length.toLocaleString('th-TH')} ศูนย์ (${totalAffectedMembers.toLocaleString('th-TH')} รายชื่อ)`,
        metadata: { order_no: orderNo, order_year: orderYear, batch_no: batchNo, center_count: centers.length },
      });

      return NextResponse.json({
        ok: true,
        centerCount: centers.length,
        totalAffectedMembers,
      });
    }

    return NextResponse.json({ error: 'ไม่รองรับคำสั่งนี้' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ดำเนินการคำสั่งแก้ไขคณะทำงานไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
