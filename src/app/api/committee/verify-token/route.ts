import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isTerminatedCenterRecord } from '@/config/centerStandards';
import { sanitizePostgrestTerm } from '@/lib/serverAuthGuard';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

function isPresidentRole(role?: string | null): boolean {
  const r = String(role || '').trim();
  return r.includes('ประธาน') && !r.includes('รองประธาน');
}

function isTokenExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  const ts = Date.parse(expiresAt);
  return Number.isFinite(ts) && ts < Date.now();
}

function generateTempPassword(): string {
  const num = crypto.randomInt(100000, 999999);
  return `Ksr@${num}`;
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token')?.trim();
  if (!token) return NextResponse.json({ error: 'ลิงก์ไม่ถูกต้อง' }, { status: 400 });

  const admin = getSupabaseAdmin();

  const { data: m } = await admin
    .from('mediation_center_committees')
    .select('id, center_id, legacy_center_key, title, first_name, last_name, committee_role, phone, citizen_id, auth_user_id, verify_token_used_at, verify_token_expires_at, term_status')
    .eq('verify_token', token)
    .neq('term_status', 'deleted')
    .maybeSingle();

  if (!m) return NextResponse.json({ error: 'ไม่พบลิงก์นี้หรือลิงก์ถูกยกเลิกแล้ว' }, { status: 404 });
  if (m.term_status === 'expired') {
    return NextResponse.json({ error: 'รายชื่อคณะทำงานนี้พ้นวาระแล้ว ไม่สามารถเปิดใช้งานบัญชีได้' }, { status: 410 });
  }
  if (m.verify_token_used_at) {
    return NextResponse.json({ used: true, error: 'ลิงก์นี้ถูกใช้งานยืนยันข้อมูลเรียบร้อยแล้ว' }, { status: 410 });
  }
  if (isTokenExpired(m.verify_token_expires_at)) {
    return NextResponse.json({ expired: true, error: 'ลิงก์นี้หมดอายุแล้ว กรุณาขอออกลิงก์ใหม่จากประธานศูนย์หรือเจ้าหน้าที่' }, { status: 410 });
  }

  let willCloseLegacyShared = false;
  const president = isPresidentRole(m.committee_role);
  if (m.center_id) {
    const { data: cRow } = await admin
      .from('mediation_centers')
      .select('center_code, legacy_rowkey, status, termination_order_no')
      .eq('id', m.center_id)
      .maybeSingle();
    if (cRow && isTerminatedCenterRecord(cRow)) {
      return NextResponse.json({ error: 'ศูนย์นี้มีคำสั่งยุติการดำเนินการแล้ว ไม่สามารถเปิดใช้งานบัญชีได้' }, { status: 410 });
    }
    if (president && cRow) {
      const safeCode = sanitizePostgrestTerm(cRow.center_code) || '__none__';
      const rowkey = sanitizePostgrestTerm(cRow.legacy_rowkey || m.legacy_center_key) || '__none__';
      const { data: legacyOpen } = await admin
        .from('app_user_profiles')
        .select('id')
        .eq('role', 'user')
        .eq('status', 'เปิด')
        .not('unit_code', 'like', 'CM-%')
        .or(`center_code.eq.${safeCode},unit_code.eq.${safeCode},legacy_center_key.eq.${rowkey}`)
        .limit(1);
      willCloseLegacyShared = (legacyOpen || []).length > 0;
    }
  }

  return NextResponse.json({
    ok: true,
    fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(),
    role: m.committee_role || 'คณะทำงาน',
    isPresident: president,
    willCloseLegacyShared,
    phone: m.phone && /^0[0-9]{9}$/.test(m.phone.replace(/\D/g, '')) ? m.phone : '',
    hasId: Boolean(m.citizen_id && m.citizen_id.replace(/\D/g, '').length === 13),
  });
}

export async function POST(req: Request) {
  try {
    const { token, citizenId, phone, pdpaAccepted } = await req.json();
    const admin = getSupabaseAdmin();

    if (pdpaAccepted !== true) {
      return NextResponse.json(
        { error: 'กรุณาอ่านและกดยอมรับประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนยืนยันข้อมูล' },
        { status: 400 }
      );
    }

    const { data: m } = await admin
      .from('mediation_center_committees')
      .select('id, center_id, legacy_center_key, title, first_name, last_name, committee_role, citizen_id, auth_user_id, verify_token_used_at, verify_token_expires_at, term_status')
      .eq('verify_token', String(token || '').trim())
      .neq('term_status', 'deleted')
      .maybeSingle();

    if (!m) return NextResponse.json({ error: 'ลิงก์ไม่ถูกต้อง' }, { status: 404 });
    if (m.term_status === 'expired') {
      return NextResponse.json({ error: 'รายชื่อคณะทำงานนี้พ้นวาระแล้ว ไม่สามารถเปิดใช้งานบัญชีได้' }, { status: 410 });
    }
    if (m.verify_token_used_at) {
      return NextResponse.json({ error: 'ลิงก์นี้ถูกใช้งานไปแล้ว' }, { status: 410 });
    }
    if (isTokenExpired(m.verify_token_expires_at)) {
      return NextResponse.json({ error: 'ลิงก์นี้หมดอายุแล้ว กรุณาขอออกลิงก์ใหม่' }, { status: 410 });
    }

    const cleanId = String(citizenId || '').replace(/\D/g, '');
    const cleanPhone = String(phone || '').replace(/\D/g, '');

    if (!isValidThaiCitizenId(cleanId)) {
      return NextResponse.json({ error: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้องตามสูตรตรวจสอบ' }, { status: 400 });
    }
    if (!/^0[0-9]{9}$/.test(cleanPhone)) {
      return NextResponse.json({ error: 'เบอร์โทรศัพท์มือถือต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0' }, { status: 400 });
    }

    const existingId = String(m.citizen_id || '').replace(/\D/g, '');
    if (existingId.length === 13 && cleanId !== existingId) {
      return NextResponse.json({ error: 'เลขบัตรประชาชนถูกล็อกแล้ว กรุณาติดต่อเจ้าหน้าที่' }, { status: 403 });
    }

    // ตรวจสอบเลขบัตรซ้ำข้ามบุคคล
    const { data: matches } = await admin
      .from('mediation_center_committees')
      .select('id, first_name, last_name')
      .eq('citizen_id', cleanId)
      .neq('id', m.id)
      .neq('term_status', 'deleted')
      .limit(5);

    const norm = (s?: string | null) => (s || '').trim();
    const mismatch = (matches || []).find(
      (x) => norm(x.first_name) !== norm(m.first_name) || norm(x.last_name) !== norm(m.last_name)
    );
    if (mismatch) {
      return NextResponse.json(
        { error: 'กรุณาติดต่อเจ้าหน้าที่เพื่อตรวจสอบ (เลขบัตรประชาชนไม่ตรงกับข้อมูลในระบบ)' },
        { status: 409 }
      );
    }

    let centerCode = 'CENTER';
    let centerName = '';
    let legacyRowkey = m.legacy_center_key || null;
    let province = '';
    let district = '';
    let subdistrict = '';

    if (m.center_id) {
      const { data: centerRow } = await admin
        .from('mediation_centers')
        .select('center_code, name, legacy_rowkey, province, district, subdistrict, status, termination_order_no')
        .eq('id', m.center_id)
        .maybeSingle();
      if (centerRow) {
        if (isTerminatedCenterRecord(centerRow)) {
          return NextResponse.json({ error: 'ศูนย์นี้มีคำสั่งยุติการดำเนินการแล้ว ไม่สามารถสร้างบัญชีเข้าใช้งานได้' }, { status: 403 });
        }
        centerCode = centerRow.center_code || centerCode;
        centerName = centerRow.name || '';
        legacyRowkey = centerRow.legacy_rowkey || legacyRowkey;
        province = centerRow.province || '';
        district = centerRow.district || '';
        subdistrict = centerRow.subdistrict || '';
      }
    }

    // หาก auth_user_id เดิมผูกอยู่กับบัญชีกลางของศูนย์ (unit_code ไม่ขึ้นต้นด้วย CM-) ให้สร้างบัญชีส่วนตัวใหม่แทน
    // หากเป็นบัญชีส่วนตัว CM- เดิมที่เคยถูกปิด (พ้นวาระแล้วกลับมาดำรงตำแหน่งใหม่) ให้เปิดใช้งานคืนและออกรหัสผ่านใหม่ให้
    let authUserId = m.auth_user_id;
    let legacySharedAuthIdToClose: string | null = null;
    let existingPersonalStatus: string | null = null;
    if (authUserId) {
      const { data: linkedProf } = await admin
        .from('app_user_profiles')
        .select('id, unit_code, status')
        .eq('id', authUserId)
        .maybeSingle();
      if (!linkedProf || !String(linkedProf.unit_code || '').startsWith('CM-')) {
        legacySharedAuthIdToClose = authUserId;
        authUserId = null;
      } else {
        existingPersonalStatus = linkedProf.status || null;
      }
    }

    let initialPassword: string | null = null;
    const fullName = `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim() || centerCode;

    if (!authUserId) {
      const shortId = String(m.id).replace(/-/g, '').slice(0, 8);
      const personalUnitCode = `CM-${shortId.toUpperCase()}`;
      const cleanUnit = String(centerCode).toLowerCase().replace(/[^a-z0-9]/g, '') || 'umd';
      const loginEmail = `${cleanUnit}-${shortId.toLowerCase()}@umd.ksr.local`;
      initialPassword = generateTempPassword();

      const { data: created, error: cErr } = await admin.auth.admin.createUser({
        email: loginEmail,
        password: initialPassword,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
          unit_code: personalUnitCode,
          center_code: centerCode,
          role: 'user',
        },
      });

      if (created?.user?.id) {
        authUserId = created.user.id;
      } else if (cErr?.message?.toLowerCase().includes('already')) {
        const { data: existingProf } = await admin
          .from('app_user_profiles')
          .select('id')
          .ilike('email', loginEmail)
          .maybeSingle();
        if (existingProf?.id) {
          authUserId = existingProf.id;
          await admin.auth.admin.updateUserById(authUserId, { password: initialPassword });
        } else {
          return NextResponse.json({ error: 'ไม่สามารถเชื่อมบัญชีเข้าสู่ระบบได้ กรุณาติดต่อเจ้าหน้าที่' }, { status: 500 });
        }
      } else {
        return NextResponse.json({ error: cErr?.message || 'สร้างบัญชีไม่สำเร็จ' }, { status: 500 });
      }

      if (authUserId) {
        const { error: profErr } = await admin.from('app_user_profiles').upsert(
          {
            id: authUserId,
            email: loginEmail,
            unit_code: personalUnitCode,
            center_code: centerCode,
            legacy_center_key: legacyRowkey,
            name: centerName || centerCode,
            province,
            district,
            subdistrict,
            phone: cleanPhone,
            role: 'user',
            status: 'เปิด',
            pdpa_accepted_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
        if (profErr) {
          return NextResponse.json({ error: `บันทึกโปรไฟล์ไม่สำเร็จ: ${profErr.message}` }, { status: 500 });
        }
      }
    } else {
      // กรณีมีบัญชีส่วนตัว CM- เดิมอยู่แล้ว: อัปเดตข้อมูลให้เป็นปัจจุบัน และเปิดสถานะคืนหากเคยถูกปิด
      if (existingPersonalStatus === 'ปิด') {
        initialPassword = generateTempPassword();
        const { error: resetErr } = await admin.auth.admin.updateUserById(authUserId, {
          password: initialPassword,
          email_confirm: true,
        });
        if (resetErr) {
          return NextResponse.json({ error: `เปิดใช้งานบัญชีเดิมคืนไม่สำเร็จ: ${resetErr.message}` }, { status: 500 });
        }
      }
      const { error: reopenErr } = await admin
        .from('app_user_profiles')
        .update({
          center_code: centerCode,
          legacy_center_key: legacyRowkey,
          name: centerName || centerCode,
          province,
          district,
          subdistrict,
          phone: cleanPhone,
          status: 'เปิด',
          pdpa_accepted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', authUserId);
      if (reopenErr) {
        return NextResponse.json({ error: `อัปเดตโปรไฟล์ไม่สำเร็จ: ${reopenErr.message}` }, { status: 500 });
      }
    }

    const { error: uErr } = await admin
      .from('mediation_center_committees')
      .update({
        citizen_id: cleanId,
        phone: cleanPhone,
        pdpa_accepted_at: new Date().toISOString(),
        verify_token_used_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        ...(authUserId ? { auth_user_id: authUserId } : {}),
      })
      .eq('id', m.id);

    if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });

    // เมื่อประธานคณะทำงานสร้างบัญชีส่วนตัวเรียบร้อยแล้ว ให้ปิดบัญชีกลางเดิมของศูนย์อัตโนมัติ
    let closedLegacyShared = false;
    if (isPresidentRole(m.committee_role)) {
      const safeCode = sanitizePostgrestTerm(centerCode) || '__none__';
      const rowkey = sanitizePostgrestTerm(legacyRowkey) || '__none__';
      const { data: closedRows } = await admin
        .from('app_user_profiles')
        .update({ status: 'ปิด', updated_at: new Date().toISOString() })
        .eq('role', 'user')
        .eq('status', 'เปิด')
        .not('unit_code', 'like', 'CM-%')
        .or(`center_code.eq.${safeCode},unit_code.eq.${safeCode},legacy_center_key.eq.${rowkey}`)
        .select('id');
      if ((closedRows || []).length > 0) closedLegacyShared = true;

      if (legacySharedAuthIdToClose && legacySharedAuthIdToClose !== authUserId) {
        const { data: closedPrev } = await admin
          .from('app_user_profiles')
          .update({ status: 'ปิด', updated_at: new Date().toISOString() })
          .eq('id', legacySharedAuthIdToClose)
          .not('unit_code', 'like', 'CM-%')
          .select('id');
        if ((closedPrev || []).length > 0) closedLegacyShared = true;
      }
    }

    return NextResponse.json({
      ok: true,
      phone: cleanPhone,
      citizenId: cleanId,
      initialPassword,
      closedLegacyShared,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
