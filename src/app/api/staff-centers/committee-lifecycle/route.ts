import { NextRequest, NextResponse } from 'next/server';
import { isCoreExecutiveRole, isExcludedFromQuota15 } from '@/config/centerStandards';
import { canAccessProvince, requireRegistryStaff, sanitizePostgrestTerm } from '@/lib/serverAuthGuard';
import { recordRegistryAudit } from '@/lib/registryAudit';

interface AmendmentChange {
  id: string;
  committee_role: string;
  term_status: 'active' | 'expired';
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      action?: 'amendment' | 'extension';
      centerId?: string;
      orderNo?: string;
      orderYear?: string;
      signedDate?: string;
      termStartDate?: string;
      termEndDate?: string;
      pdfUrl?: string;
      reason?: string;
      changes?: AmendmentChange[];
      selectedIds?: string[];
      expireUnselected?: boolean;
    };

    const orderNo = String(body.orderNo || '').trim();
    const orderYear = String(body.orderYear || '').replace(/\D/g, '').slice(0, 4);
    if (!body.centerId || !orderNo || orderYear.length !== 4) {
      return NextResponse.json({ error: 'กรุณาระบุเลขที่คำสั่งและปีคำสั่ง (พ.ศ. 4 หลัก) ให้ครบถ้วน' }, { status: 400 });
    }

    const { data: center } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, province, legacy_rowkey, status')
      .eq('id', body.centerId)
      .single();

    if (!center) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์ในระบบ' }, { status: 404 });
    }
    if (!canAccessProvince(profile, center.province)) {
      return NextResponse.json({ error: 'สามารถดำเนินการได้เฉพาะศูนย์ในจังหวัดที่รับผิดชอบเท่านั้น' }, { status: 403 });
    }

    const rowkey = sanitizePostgrestTerm(center.legacy_rowkey) || '__none__';
    const { data: members } = await admin
      .from('mediation_center_committees')
      .select('id, first_name, last_name, citizen_id, committee_role, term_status, center_id, legacy_center_key')
      .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey}`)
      .neq('term_status', 'deleted');

    const memberList = members || [];
    const nowIso = new Date().toISOString();

    if (body.action === 'amendment') {
      const changes = Array.isArray(body.changes) ? body.changes : [];
      if (changes.length === 0) {
        return NextResponse.json({ error: 'ยังไม่มีรายการเปลี่ยนแปลงคณะทำงาน' }, { status: 400 });
      }

      const changeMap = new Map(changes.map((c) => [c.id, c]));
      const { data: settingsRow } = await admin
        .from('mediation_registry_settings')
        .select('committee_quota')
        .eq('id', 1)
        .maybeSingle();
      const maxQuota = Number(settingsRow?.committee_quota) > 0 ? Number(settingsRow?.committee_quota) : 15;

      // ตรวจสอบโควตาหลังการเปลี่ยนแปลง
      const resultingActive = memberList.filter((m) => {
        const ch = changeMap.get(m.id);
        const role = ch ? ch.committee_role : m.committee_role;
        const st = ch ? ch.term_status : m.term_status;
        return !isExcludedFromQuota15(role, st);
      });
      if (resultingActive.length > maxQuota) {
        return NextResponse.json(
          { error: `จำนวนคณะทำงานที่ดำรงตำแหน่งเกินโควตา ${maxQuota.toLocaleString('th-TH')} คน (ไม่นับที่ปรึกษา)` },
          { status: 409 }
        );
      }

      // ตรวจสอบการถือ 4 ตำแหน่งหลักซ้ำข้ามศูนย์สำหรับคนที่ถูกสลับขึ้นมาดำรงตำแหน่งหลัก
      for (const ch of changes) {
        const orig = memberList.find((m) => m.id === ch.id);
        if (!orig) continue;
        const cleanCid = String(orig.citizen_id || '').replace(/\D/g, '');
        if (cleanCid.length === 13 && ch.term_status === 'active' && isCoreExecutiveRole(ch.committee_role)) {
          const { data: dups } = await admin
            .from('mediation_center_committees')
            .select('id, center_id, legacy_center_key, committee_role, term_status')
            .eq('citizen_id', cleanCid)
            .neq('term_status', 'deleted')
            .neq('term_status', 'expired')
            .limit(20);
          const conflict = (dups || []).find((row) => {
            if (row.id === orig.id || !isCoreExecutiveRole(row.committee_role)) return false;
            const sameCenter =
              row.center_id === center.id ||
              (center.legacy_rowkey && row.legacy_center_key === center.legacy_rowkey);
            return !sameCenter;
          });
          if (conflict) {
            return NextResponse.json(
              {
                error: `${orig.first_name} ${orig.last_name} ดำรงตำแหน่ง "${conflict.committee_role}" อยู่ที่ศูนย์อื่นแล้ว (4 ตำแหน่งหลักเป็นได้เพียงศูนย์เดียว)`,
              },
              { status: 409 }
            );
          }
        }
      }

      let updatedCount = 0;
      let expiredCount = 0;
      for (const ch of changes) {
        const orig = memberList.find((m) => m.id === ch.id);
        if (!orig) continue;
        if (orig.committee_role === ch.committee_role && orig.term_status === ch.term_status) continue;
        const { error: uErr } = await admin
          .from('mediation_center_committees')
          .update({
            committee_role: ch.committee_role,
            term_status: ch.term_status,
            amendment_order_no: orderNo,
            amendment_order_year: orderYear,
            updated_at: nowIso,
          })
          .eq('id', orig.id);
        if (uErr) throw uErr;
        updatedCount += 1;
        if (ch.term_status === 'expired') expiredCount += 1;
      }

      const summaryText = `คำสั่งแก้ไขคณะทำงานที่ ${orderNo}/${orderYear} (ปรับปรุง ${updatedCount.toLocaleString('th-TH')} รายชื่อ${expiredCount > 0 ? `, พ้นวาระ ${expiredCount} รายชื่อ` : ''})`;

      await admin.from('mediation_center_orders').insert([
        {
          center_id: center.id,
          center_code: center.center_code,
          province: center.province,
          order_type: 'amendment',
          order_no: orderNo,
          order_year: orderYear,
          signed_date: body.signedDate || null,
          reason: body.reason?.trim() || null,
          summary: summaryText,
          pdf_url: body.pdfUrl?.trim() || null,
          affected_count: updatedCount,
          created_by: profile.id,
          created_by_name: profile.name || profile.unit_code || profile.email,
        },
      ]);

      await recordRegistryAudit(admin, profile, {
        action: 'committee_update',
        entityType: 'committee',
        entityId: center.id,
        centerId: center.id,
        centerCode: center.center_code,
        province: center.province,
        summary: summaryText,
        metadata: { order_no: orderNo, order_year: orderYear, updated_count: updatedCount, expired_count: expiredCount },
      });

      return NextResponse.json({ ok: true, updatedCount, summary: summaryText });
    }

    if (body.action === 'extension') {
      const selectedIds = Array.isArray(body.selectedIds) ? body.selectedIds.filter(Boolean) : [];
      if (selectedIds.length === 0) {
        return NextResponse.json({ error: 'กรุณาเลือกรายชื่อคณะทำงานที่ได้รับการต่อวาระอย่างน้อย 1 คน' }, { status: 400 });
      }
      if (!body.termStartDate || !body.termEndDate) {
        return NextResponse.json({ error: 'กรุณาระบุวันเริ่มต้นวาระใหม่และวันครบวาระ' }, { status: 400 });
      }
      if (body.termEndDate <= body.termStartDate) {
        return NextResponse.json({ error: 'วันครบวาระต้องอยู่หลังวันเริ่มต้นวาระใหม่' }, { status: 400 });
      }

      const validSelected = memberList.filter((m) => selectedIds.includes(m.id)).map((m) => m.id);
      if (validSelected.length > 0) {
        const { error: extErr } = await admin
          .from('mediation_center_committees')
          .update({
            term_status: 'active',
            extension_order_no: orderNo,
            extension_order_year: orderYear,
            term_start_date: body.termStartDate,
            term_end_date: body.termEndDate,
            updated_at: nowIso,
          })
          .in('id', validSelected);
        if (extErr) throw extErr;
      }

      let expiredOthersCount = 0;
      if (body.expireUnselected) {
        const unselectedActive = memberList
          .filter((m) => m.term_status !== 'expired' && !validSelected.includes(m.id))
          .map((m) => m.id);
        if (unselectedActive.length > 0) {
          const { error: expErr } = await admin
            .from('mediation_center_committees')
            .update({
              term_status: 'expired',
              extension_order_no: orderNo,
              extension_order_year: orderYear,
              updated_at: nowIso,
            })
            .in('id', unselectedActive);
          if (expErr) throw expErr;
          expiredOthersCount = unselectedActive.length;
        }
      }

      const summaryText = `คำสั่งต่อวาระคณะทำงานที่ ${orderNo}/${orderYear} (ต่อวาระ ${validSelected.length.toLocaleString('th-TH')} คน${expiredOthersCount > 0 ? `, พ้นวาระ ${expiredOthersCount} คน` : ''})`;

      await admin.from('mediation_center_orders').insert([
        {
          center_id: center.id,
          center_code: center.center_code,
          province: center.province,
          order_type: 'extension',
          order_no: orderNo,
          order_year: orderYear,
          signed_date: body.signedDate || null,
          effective_start_date: body.termStartDate,
          effective_end_date: body.termEndDate,
          reason: body.reason?.trim() || null,
          summary: summaryText,
          pdf_url: body.pdfUrl?.trim() || null,
          affected_count: validSelected.length,
          created_by: profile.id,
          created_by_name: profile.name || profile.unit_code || profile.email,
        },
      ]);

      await recordRegistryAudit(admin, profile, {
        action: 'committee_update',
        entityType: 'committee',
        entityId: center.id,
        centerId: center.id,
        centerCode: center.center_code,
        province: center.province,
        summary: summaryText,
        metadata: {
          order_no: orderNo,
          order_year: orderYear,
          extended_count: validSelected.length,
          term_start_date: body.termStartDate,
          term_end_date: body.termEndDate,
        },
      });

      return NextResponse.json({ ok: true, extendedCount: validSelected.length, expiredOthersCount, summary: summaryText });
    }

    return NextResponse.json({ error: 'ไม่รองรับประเภทคำสั่งนี้' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกคำสั่งคณะทำงานไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
