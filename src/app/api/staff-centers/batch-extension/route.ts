import { NextRequest, NextResponse } from 'next/server';
import { isExcludedFromQuota15, isTerminatedCenterRecord } from '@/config/centerStandards';
import { canAccessProvince, requireRegistryStaff } from '@/lib/serverAuthGuard';
import { recordRegistryAudit } from '@/lib/registryAudit';
import type {
  PendingExtensionData,
  StagedCommitteeChange,
  StagedNewCommitteeMember,
} from '@/types/staffCenters';

function addYearsIso(startIso: string, years: number): string {
  const parts = startIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const d = new Date(Date.UTC(parts[0] + years, parts[1] - 1, parts[2] - 1));
  return d.toISOString().slice(0, 10);
}

function isValidCitizenChecksum(cid: string): boolean {
  if (!/^\d{13}$/.test(cid)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(cid[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(cid[12]);
}

/**
 * จัดการคิวคำสั่งต่อวาระคณะทำงานแบบกลุ่ม (รองรับคัดกรองรายชื่อเดิม เปลี่ยนตำแหน่ง พ้นวาระ และเพิ่มคนใหม่พร้อมที่อยู่):
 * - stage: บันทึกผลการคัดกรองรายชื่อต่อวาระเข้าคิวรอคำสั่ง (ยังไม่กรอกเลขคำสั่ง)
 * - unstage: นำศูนย์ออกจากคิวรอคำสั่งต่อวาระ
 * - commit_batch: ลงนามและบันทึกเลขคำสั่งต่อวาระให้หลายศูนย์พร้อมกันในชุดเดียว
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      action?: 'stage' | 'unstage' | 'commit_batch';
      centerId?: string;
      centerIds?: string[];
      batchId?: string;
      reason?: string;
      selectedMemberIds?: string[];
      expireUnselected?: boolean;
      changes?: StagedCommitteeChange[];
      newMembers?: StagedNewCommitteeMember[];
      orderNo?: string;
      orderYear?: string;
      signedDate?: string;
      termStartDate?: string;
      termEndDate?: string;
      perCenterEffectiveDates?: Record<string, { startDate?: string; endDate?: string }>;
      pdfUrl?: string;
    };

    const nowIso = new Date().toISOString();

    if (body.action === 'stage' || body.action === 'unstage') {
      if (!body.centerId) return NextResponse.json({ error: 'ไม่พบรหัสศูนย์' }, { status: 400 });
      const { data: center } = await admin
        .from('mediation_centers')
        .select('id, center_code, province, status, termination_order_no')
        .eq('id', body.centerId)
        .single();
      if (!center) return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์' }, { status: 404 });
      if (!canAccessProvince(profile, center.province)) {
        return NextResponse.json({ error: 'ดำเนินการได้เฉพาะศูนย์ในจังหวัดที่รับผิดชอบเท่านั้น' }, { status: 403 });
      }
      if (body.action === 'stage' && isTerminatedCenterRecord(center)) {
        return NextResponse.json({ error: 'ศูนย์นี้ยุติการดำเนินการแล้ว ไม่สามารถส่งคำขอต่อวาระได้' }, { status: 403 });
      }

      if (body.action === 'unstage') {
        await admin
          .from('mediation_centers')
          .update({
            has_pending_extension: false,
            pending_extension_data: null,
            draft_extension_batch_id: null,
            updated_at: nowIso,
          })
          .eq('id', center.id);
        return NextResponse.json({ ok: true, summary: `นำศูนย์ ${center.center_code} ออกจากคิวรอต่อวาระแล้ว` });
      }

      const changes = Array.isArray(body.changes) ? body.changes : [];
      const newMembers = Array.isArray(body.newMembers) ? body.newMembers : [];
      for (const nm of newMembers) {
        const cleanCid = String(nm.citizen_id || '').replace(/\D/g, '');
        if (!isValidCitizenChecksum(cleanCid)) {
          return NextResponse.json({ error: `เลขบัตรประชาชนของ ${nm.first_name || 'ผู้สมัครใหม่'} ไม่ถูกต้องตามสูตร 13 หลัก` }, { status: 400 });
        }
        if (!nm.first_name?.trim() || !nm.last_name?.trim()) {
          return NextResponse.json({ error: 'กรุณาระบุชื่อและนามสกุลของคณะทำงานคนใหม่ให้ครบถ้วน' }, { status: 400 });
        }
      }

      const { data: cfg } = await admin.from('mediation_registry_settings').select('committee_quota').eq('id', 1).maybeSingle();
      const maxQuota = Number(cfg?.committee_quota) > 0 ? Number(cfg?.committee_quota) : 15;
      const activeAfterCount =
        changes.filter((ch) => !isExcludedFromQuota15(ch.committee_role, ch.term_status)).length +
        newMembers.filter((nm) => !isExcludedFromQuota15(nm.committee_role, 'active')).length;
      if (changes.length > 0 && activeAfterCount > maxQuota) {
        return NextResponse.json(
          { error: `จำนวนคณะทำงานหลังต่อวาระเกินโควตา ${maxQuota.toLocaleString('th-TH')} คน (ไม่นับที่ปรึกษา)` },
          { status: 409 }
        );
      }

      const payload: PendingExtensionData = {
        reason: String(body.reason || '').trim() || 'ขอต่อวาระคณะทำงานประจำศูนย์',
        selected_member_ids:
          changes.length > 0
            ? changes.filter((c) => c.term_status === 'active').map((c) => c.id)
            : Array.isArray(body.selectedMemberIds) && body.selectedMemberIds.length > 0
              ? body.selectedMemberIds
              : undefined,
        expire_unselected: Boolean(body.expireUnselected),
        changes: changes.length > 0 ? changes : undefined,
        new_members: newMembers.length > 0 ? newMembers : undefined,
        staged_at: nowIso,
        staged_by: profile.id,
        staged_by_name: profile.name || profile.unit_code || profile.email,
      };
      const { error } = await admin
        .from('mediation_centers')
        .update({ has_pending_extension: true, pending_extension_data: payload, updated_at: nowIso })
        .eq('id', center.id);
      if (error) throw error;
      return NextResponse.json({ ok: true, summary: `บันทึกคัดกรองรายชื่อต่อวาระของ ${center.center_code} เข้าคิวเรียบร้อยแล้ว` });
    }

    if (body.action === 'commit_batch') {
      const centerIds = Array.isArray(body.centerIds) ? body.centerIds.filter(Boolean) : [];
      const orderNo = String(body.orderNo || '').trim();
      const orderYear = String(body.orderYear || '').replace(/\D/g, '').slice(0, 4);
      const signedDate = String(body.signedDate || '').trim() || nowIso.slice(0, 10);
      const defaultStartDate = String(body.termStartDate || '').trim() || signedDate;
      const perCenterDates = body.perCenterEffectiveDates || {};

      if (centerIds.length === 0 || !orderNo || orderYear.length !== 4) {
        return NextResponse.json({ error: 'กรุณาเลือกศูนย์และระบุเลขคำสั่งต่อวาระกับปี พ.ศ. 4 หลักให้ครบถ้วน' }, { status: 400 });
      }

      const [{ data: cfgRow }, { data: centers }] = await Promise.all([
        admin.from('mediation_registry_settings').select('default_term_years').eq('id', 1).maybeSingle(),
        admin
          .from('mediation_centers')
          .select('id, center_code, name, province, district, subdistrict, pending_extension_data')
          .in('id', centerIds),
      ]);
      const termYears = Number(cfgRow?.default_term_years) >= 1 ? Math.round(Number(cfgRow?.default_term_years)) : 3;

      if (!centers || centers.length === 0) {
        return NextResponse.json({ error: 'ไม่พบศูนย์ในชุดที่เลือก' }, { status: 404 });
      }

      let totalExtendedMembers = 0;
      let totalAddedMembers = 0;

      for (const c of centers) {
        if (!canAccessProvince(profile, c.province)) {
          return NextResponse.json({ error: `ไม่มีสิทธิ์ออกคำสั่งข้ามจังหวัด (${c.province})` }, { status: 403 });
        }
        const customDates = perCenterDates[c.id];
        const cStart = String(customDates?.startDate || '').trim() || defaultStartDate;
        const cEnd = String(customDates?.endDate || '').trim() || addYearsIso(cStart, termYears);
        const staged = (c.pending_extension_data || {}) as PendingExtensionData;

        const { count: prevExtCount } = await admin
          .from('mediation_center_orders')
          .select('id', { count: 'exact', head: true })
          .eq('center_id', c.id)
          .eq('order_type', 'extension');
        const nextRoundNo = (prevExtCount || 0) + 1;

        const renewedNames: string[] = [];
        const addedNames: string[] = [];
        const expiredNames: string[] = [];
        let centerExtendedCount = 0;

        if (Array.isArray(staged.changes) && staged.changes.length > 0) {
          const chIds = staged.changes.map((x) => x.id);
          const { data: existingRows } = await admin
            .from('mediation_center_committees')
            .select('id, title, first_name, last_name, order_history')
            .in('id', chIds);
          const existMap = new Map((existingRows || []).map((r) => [r.id as string, r]));

          for (const ch of staged.changes) {
            const isActive = ch.term_status === 'active';
            const prev = existMap.get(ch.id);
            const fullName = prev ? `${prev.title || ''}${prev.first_name} ${prev.last_name}`.trim() : ch.id;
            const prevHist = Array.isArray(prev?.order_history) ? prev.order_history : [];
            const nextHist = [
              ...prevHist,
              {
                type: 'extension',
                order_no: orderNo,
                order_year: orderYear,
                signed_date: signedDate,
                effective_start_date: isActive ? cStart : null,
                effective_end_date: isActive ? cEnd : null,
                role: ch.committee_role,
                status: ch.term_status,
                action: isActive ? 'renewed' : 'expired_at_renewal',
              },
            ];
            // คงเลขคำสั่งเดิมของคนพ้นวาระไว้ไม่ลบทิ้ง และอัปเดตเลขคำสั่งต่อวาระเฉพาะคนที่ได้รับการต่อวาระจริง
            const updateFields = isActive
              ? {
                  committee_role: ch.committee_role,
                  term_status: 'active',
                  extension_order_no: orderNo,
                  extension_order_year: orderYear,
                  term_start_date: cStart,
                  term_end_date: cEnd,
                  order_history: nextHist,
                  updated_at: nowIso,
                }
              : {
                  committee_role: ch.committee_role,
                  term_status: 'expired',
                  order_history: nextHist,
                  updated_at: nowIso,
                };
            const { error: uErr } = await admin.from('mediation_center_committees').update(updateFields).eq('id', ch.id);
            if (uErr) throw uErr;
            if (isActive) {
              centerExtendedCount += 1;
              renewedNames.push(fullName);
            } else {
              expiredNames.push(fullName);
            }
          }
        } else {
          let targetIds = Array.isArray(staged.selected_member_ids) ? staged.selected_member_ids : [];
          let targetRows: any[] = [];
          if (targetIds.length === 0) {
            const { data: activeMembers } = await admin
              .from('mediation_center_committees')
              .select('id, title, first_name, last_name, committee_role, order_history')
              .eq('center_id', c.id)
              .neq('term_status', 'deleted')
              .neq('term_status', 'expired');
            targetRows = activeMembers || [];
            targetIds = targetRows.map((m) => m.id);
          } else {
            const { data: selRows } = await admin
              .from('mediation_center_committees')
              .select('id, title, first_name, last_name, committee_role, order_history')
              .in('id', targetIds);
            targetRows = selRows || [];
          }
          for (const m of targetRows) {
            const prevHist = Array.isArray(m.order_history) ? m.order_history : [];
            const nextHist = [
              ...prevHist,
              {
                type: 'extension',
                order_no: orderNo,
                order_year: orderYear,
                signed_date: signedDate,
                effective_start_date: cStart,
                effective_end_date: cEnd,
                role: m.committee_role,
                status: 'active',
                action: 'renewed',
              },
            ];
            const { error: uErr } = await admin
              .from('mediation_center_committees')
              .update({
                extension_order_no: orderNo,
                extension_order_year: orderYear,
                term_start_date: cStart,
                term_end_date: cEnd,
                term_status: 'active',
                order_history: nextHist,
                updated_at: nowIso,
              })
              .eq('id', m.id);
            if (uErr) throw uErr;
            renewedNames.push(`${m.title || ''}${m.first_name} ${m.last_name}`.trim());
          }
          centerExtendedCount += targetRows.length;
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
              term_start_date: cStart,
              term_end_date: cEnd,
              extension_order_no: orderNo,
              extension_order_year: orderYear,
              order_history: [
                {
                  type: 'extension',
                  order_no: orderNo,
                  order_year: orderYear,
                  signed_date: signedDate,
                  effective_start_date: cStart,
                  effective_end_date: cEnd,
                  role: nm.committee_role,
                  status: 'active',
                  action: 'appointed_at_renewal',
                },
              ],
              updated_at: nowIso,
            };
          });
          const { error: insErr } = await admin.from('mediation_center_committees').insert(inserts);
          if (insErr) throw insErr;
          centerExtendedCount += inserts.length;
          totalAddedMembers += inserts.length;
        }

        totalExtendedMembers += centerExtendedCount;

        const { error: ordErr } = await admin.from('mediation_center_orders').upsert(
          [
            {
              center_id: c.id,
              center_code: c.center_code,
              province: c.province,
              order_type: 'extension',
              order_no: orderNo,
              order_year: orderYear,
              signed_date: signedDate,
              effective_start_date: cStart,
              effective_end_date: cEnd,
              round_no: nextRoundNo,
              source: 'web',
              reason: staged.reason || null,
              summary: `คำสั่งต่อวาระคณะทำงาน (รอบที่ ${nextRoundNo}) ที่ ${orderNo}/${orderYear} (${centerExtendedCount.toLocaleString('th-TH')} คน)`,
              member_snapshot: { renewed: renewedNames, added: addedNames, expired: expiredNames },
              pdf_url: body.pdfUrl?.trim() || null,
              affected_count: centerExtendedCount,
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
            has_pending_extension: false,
            pending_extension_data: null,
            draft_extension_batch_id: null,
            updated_at: nowIso,
          })
          .eq('id', c.id);
      }

      if (body.batchId) {
        await admin
          .from('mediation_order_batches')
          .update({
            batch_status: 'signed',
            order_no: orderNo,
            order_year: orderYear,
            signed_date: signedDate,
            pdf_url: body.pdfUrl?.trim() || null,
            updated_at: nowIso,
          })
          .eq('id', body.batchId);
      }

      await recordRegistryAudit(admin, profile, {
        action: 'committee_extension_batch',
        entityType: 'committee',
        entityId: body.batchId || null,
        summary: `บันทึกคำสั่งต่อวาระแบบกลุ่ม ที่ ${orderNo}/${orderYear} จำนวน ${centers.length.toLocaleString('th-TH')} ศูนย์ (${totalExtendedMembers.toLocaleString('th-TH')} คน${totalAddedMembers > 0 ? `, แต่งตั้งใหม่ ${totalAddedMembers.toLocaleString('th-TH')} คน` : ''})`,
        metadata: { orderNo, orderYear, signedDate, perCenterEffectiveDates: perCenterDates, centerCount: centers.length, totalExtendedMembers, totalAddedMembers },
      });

      return NextResponse.json({
        ok: true,
        summary: `บันทึกคำสั่งต่อวาระ ที่ ${orderNo}/${orderYear} สำเร็จ ${centers.length.toLocaleString('th-TH')} ศูนย์ (${totalExtendedMembers.toLocaleString('th-TH')} คน)`,
      });
    }

    return NextResponse.json({ error: 'ไม่รองรับคำสั่งนี้' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ดำเนินการคำสั่งต่อวาระแบบกลุ่มไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
