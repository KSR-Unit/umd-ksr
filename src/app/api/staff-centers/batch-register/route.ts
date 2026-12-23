import { NextRequest, NextResponse } from 'next/server';
import { canAccessProvince, requireRegistryStaff } from '@/lib/serverAuthGuard';
import { recordRegistryAudit } from '@/lib/registryAudit';
import { provisionSingleCenterAccount } from '@/lib/centerAccountProvisioner';
import { addYearsIsoDate, deriveOwnerRefCode } from '@/utils/registrarDocFormatters';
import { toBePartsFromIso } from '@/components/staff-centers/CenterRegistryFields';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      batchId?: string;
      centerIds?: string[];
      batchNo?: string;
      orderNo?: string;
      orderYear?: string;
      signedDateIso?: string;
      orderPdfUrl?: string;
      autoProvision?: boolean;
    };

    const centerIds = Array.isArray(body.centerIds) ? body.centerIds.filter(Boolean) : [];
    const batchNo = String(body.batchNo || '').trim();
    const orderNo = String(body.orderNo || '').trim();
    const orderYear = String(body.orderYear || '').replace(/\D/g, '').slice(0, 4);
    const signedDateIso = String(body.signedDateIso || '').trim();

    if (centerIds.length === 0) {
      return NextResponse.json({ error: 'กรุณาเลือกศูนย์ที่ต้องการขึ้นทะเบียนอย่างน้อย 1 ศูนย์' }, { status: 400 });
    }
    if (!batchNo || !orderNo || orderYear.length !== 4 || !/^\d{4}-\d{2}-\d{2}$/.test(signedDateIso)) {
      return NextResponse.json(
        { error: 'กรุณาระบุครั้งที่ประกาศ/คำสั่ง เลขที่คำสั่ง ปี พ.ศ. 4 หลัก และวันที่ลงนามให้ครบถ้วน' },
        { status: 400 }
      );
    }

    const { data: settingsRow } = await admin
      .from('mediation_registry_settings')
      .select('default_term_years')
      .eq('id', 1)
      .maybeSingle();
    const rawTerm = Number(settingsRow?.default_term_years);
    const termYears = rawTerm >= 1 && rawTerm <= 10 ? Math.round(rawTerm) : 3;

    const { data: centers, error: fetchErr } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, center_type_current, province, district, subdistrict, phone, legacy_rowkey, status, owner_ref_code, has_qualification, is_score_passed')
      .in('id', centerIds);

    if (fetchErr || !centers || centers.length === 0) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์ที่เลือก' }, { status: 404 });
    }

    for (const c of centers) {
      if (!canAccessProvince(profile, c.province)) {
        return NextResponse.json({ error: `ไม่มีสิทธิ์อนุมัติศูนย์ข้ามจังหวัด (${c.province})` }, { status: 403 });
      }
      if (!c.has_qualification || !c.is_score_passed) {
        return NextResponse.json(
          { error: `ศูนย์ ${c.center_code} ยังไม่ผ่านการตรวจคณะทำงานหรือผลประเมินตั้งศูนย์` },
          { status: 409 }
        );
      }
    }

    const beDate = toBePartsFromIso(signedDateIso);
    const thaiMonths = [
      'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
      'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
    ];
    const mIdx = parseInt(beDate.month || '0', 10);
    const thaiMonthName = mIdx >= 1 && mIdx <= 12 ? thaiMonths[mIdx - 1] : beDate.month;
    const roundParts = batchNo.split('/');
    const roundNo = (roundParts[0] || batchNo).trim();
    const roundYear = (roundParts[1] || orderYear).replace(/\D/g, '').slice(0, 4) || orderYear;
    const fullBatchNo = `${roundNo}/${roundYear}`;
    const termEndDate = addYearsIsoDate(signedDateIso, termYears);
    const nowIso = new Date().toISOString();
    const pdfUrl = body.orderPdfUrl?.trim() || null;

    // 1. อัปเดตสถานะศูนย์ เลขประกาศครั้งที่ (ตรงตามมาตรฐานข้อมูลเดิมทั้ง 2,485 ศูนย์) และเลขเจ้าของเรื่อง
    for (const c of centers) {
      const { error: uErr } = await admin
        .from('mediation_centers')
        .update({
          status: 'ขึ้นทะเบียนแล้ว',
          registration_batch_no: fullBatchNo,
          owner_ref_code: deriveOwnerRefCode(c.center_code, c.owner_ref_code),
          order_no: roundNo,
          order_year: roundYear,
          order_date_day: beDate.day,
          order_date_month: thaiMonthName,
          order_date_year: beDate.year,
          draft_registration_batch_id: null,
          ...(pdfUrl ? { order_pdf_url: pdfUrl } : {}),
          updated_at: nowIso,
        })
        .eq('id', c.id);
      if (uErr) throw uErr;
    }

    if (body.batchId) {
      await admin
        .from('mediation_order_batches')
        .update({
          batch_status: 'signed',
          batch_no: roundNo,
          batch_year: roundYear,
          order_no: orderNo,
          order_year: orderYear,
          signed_date: signedDateIso,
          pdf_url: pdfUrl,
          updated_at: nowIso,
        })
        .eq('id', body.batchId);
    }

    // 2. ประทับเลขคำสั่งตั้งศูนย์และวาระดำรงตำแหน่ง (3 ปี) ให้คณะทำงานที่ดำรงตำแหน่งของทุกศูนย์ในชุดนี้
    const { data: activeCommittees, error: cmFetchErr } = await admin
      .from('mediation_center_committees')
      .select('id, center_id')
      .in('center_id', centerIds)
      .neq('term_status', 'deleted')
      .neq('term_status', 'expired');
    if (cmFetchErr) throw cmFetchErr;

    if (activeCommittees && activeCommittees.length > 0) {
      const { error: cmUpdErr } = await admin
        .from('mediation_center_committees')
        .update({
          order_no: orderNo,
          order_year: orderYear,
          is_verified: true,
          term_start_date: signedDateIso,
          term_end_date: termEndDate || null,
          updated_at: nowIso,
        })
        .in(
          'id',
          activeCommittees.map((x) => x.id)
        );
      if (cmUpdErr) throw cmUpdErr;
    }

    const countByCenter = new Map<string, number>();
    for (const cm of activeCommittees || []) {
      const cid = String(cm.center_id || '');
      countByCenter.set(cid, (countByCenter.get(cid) || 0) + 1);
    }

    // 3. บันทึกแฟ้มประวัติประกาศและคำสั่งนายทะเบียนของแต่ละศูนย์
    await admin.from('mediation_center_orders').insert(
      centers.map((c) => ({
        center_id: c.id,
        center_code: c.center_code,
        province: c.province,
        order_type: 'establishment',
        batch_no: batchNo,
        order_no: orderNo,
        order_year: orderYear,
        signed_date: signedDateIso,
        effective_start_date: signedDateIso,
        effective_end_date: termEndDate || null,
        summary: `ประกาศขึ้นทะเบียนศูนย์ฯ ครั้งที่ ${batchNo} และคำสั่งแต่งตั้งคณะทำงานที่ ${orderNo}/${orderYear} (วาระ ${termYears} ปี)`,
        pdf_url: pdfUrl,
        affected_count: countByCenter.get(c.id) || 0,
        created_by: profile.id,
        created_by_name: profile.name || profile.unit_code || profile.email,
      }))
    );

    await recordRegistryAudit(admin, profile, {
      action: 'center_batch_register',
      entityType: 'center',
      summary: `อนุมัติประกาศขึ้นทะเบียนศูนย์ ครั้งที่ ${batchNo} และคำสั่งที่ ${orderNo}/${orderYear} รวม ${centers.length.toLocaleString('th-TH')} ศูนย์`,
      metadata: {
        batch_no: batchNo,
        order_no: orderNo,
        order_year: orderYear,
        signed_date: signedDateIso,
        term_end_date: termEndDate,
        center_count: centers.length,
      },
    });

    // 4. สร้างบัญชีเข้าใช้งานระบบรายงานผลให้ศูนย์ที่ยังไม่มีบัญชี
    const createdAccounts: any[] = [];
    if (body.autoProvision) {
      for (const c of centers) {
        if (!c.center_code) continue;
        const provRes = await provisionSingleCenterAccount(admin, c).catch(() => null);
        if (provRes && !provRes.alreadyExists && 'initialPassword' in provRes.account) {
          createdAccounts.push({
            center_code: c.center_code,
            center_name: c.name || c.center_code,
            province: c.province || '',
            unit_code: provRes.account.unit_code,
            email: provRes.account.email,
            initialPassword: provRes.account.initialPassword,
          });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      registeredCount: centers.length,
      termEndDate,
      createdAccounts,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกประกาศและคำสั่งขึ้นทะเบียนไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
