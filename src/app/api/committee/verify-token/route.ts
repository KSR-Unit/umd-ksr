import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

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
    .select('id, title, first_name, last_name, committee_role, phone, citizen_id, verify_token_used_at, verify_token_expires_at, term_status')
    .eq('verify_token', token)
    .neq('term_status', 'deleted')
    .maybeSingle();

  if (!m) return NextResponse.json({ error: 'ไม่พบลิงก์นี้หรือลิงก์ถูกยกเลิกแล้ว' }, { status: 404 });
  if (m.verify_token_used_at) {
    return NextResponse.json({ used: true, error: 'ลิงก์นี้ถูกใช้งานยืนยันข้อมูลเรียบร้อยแล้ว' }, { status: 410 });
  }
  if (isTokenExpired(m.verify_token_expires_at)) {
    return NextResponse.json({ expired: true, error: 'ลิงก์นี้หมดอายุแล้ว กรุณาขอออกลิงก์ใหม่จากประธานศูนย์หรือเจ้าหน้าที่' }, { status: 410 });
  }

  return NextResponse.json({
    ok: true,
    fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(),
    role: m.committee_role || 'คณะทำงาน',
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
      .select('id, center_id, legacy_center_key, title, first_name, last_name, citizen_id, auth_user_id, verify_token_used_at, verify_token_expires_at, term_status')
      .eq('verify_token', String(token || '').trim())
      .neq('term_status', 'deleted')
      .maybeSingle();

    if (!m) return NextResponse.json({ error: 'ลิงก์ไม่ถูกต้อง' }, { status: 404 });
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

    let authUserId = m.auth_user_id;
    let initialPassword: string | null = null;

    if (!authUserId) {
      let centerCode = 'CENTER';
      let legacyRowkey = m.legacy_center_key || null;
      let province = '';
      let district = '';
      let subdistrict = '';

      if (m.center_id) {
        const { data: centerRow } = await admin
          .from('mediation_centers')
          .select('center_code, legacy_rowkey, province, district, subdistrict')
          .eq('id', m.center_id)
          .maybeSingle();
        if (centerRow) {
          centerCode = centerRow.center_code || centerCode;
          legacyRowkey = centerRow.legacy_rowkey || legacyRowkey;
          province = centerRow.province || '';
          district = centerRow.district || '';
          subdistrict = centerRow.subdistrict || '';
        }
      }

      const shortId = String(m.id).replace(/-/g, '').slice(0, 8);
      const personalUnitCode = `CM-${shortId.toUpperCase()}`;
      const cleanUnit = String(centerCode).toLowerCase().replace(/[^a-z0-9]/g, '') || 'umd';
      const loginEmail = `${cleanUnit}-${shortId.toLowerCase()}@umd.ksr.local`;
      initialPassword = generateTempPassword();
      const fullName = `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim() || centerCode;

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
            name: fullName,
            province,
            district,
            subdistrict,
            phone: cleanPhone,
            role: 'user',
            status: 'เปิด',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
        if (profErr) {
          return NextResponse.json({ error: `บันทึกโปรไฟล์ไม่สำเร็จ: ${profErr.message}` }, { status: 500 });
        }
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
    return NextResponse.json({
      ok: true,
      phone: cleanPhone,
      citizenId: cleanId,
      initialPassword,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
