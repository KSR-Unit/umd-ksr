import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

function getAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return null;
  return createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('token')?.trim();
  if (!token) return NextResponse.json({ error: 'ลิงก์ไม่ถูกต้อง' }, { status: 400 });

  const admin = getAdmin();
  if (!admin) return NextResponse.json({ error: 'Server config error' }, { status: 500 });

  const { data: m } = await admin
    .from('mediation_center_committees')
    .select('id, title, first_name, last_name, committee_role, phone, citizen_id, verify_token_used_at')
    .eq('verify_token', token)
    .maybeSingle();

  if (!m) return NextResponse.json({ error: 'ไม่พบลิงก์นี้หรือลิงก์หมดอายุแล้ว' }, { status: 404 });
  if (m.verify_token_used_at) {
    return NextResponse.json({ used: true, error: 'ลิงก์นี้ถูกใช้งานยืนยันข้อมูลเรียบร้อยแล้ว' }, { status: 410 });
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
    const { token, citizenId, phone } = await req.json();
    const admin = getAdmin();
    if (!admin) return NextResponse.json({ error: 'Server config error' }, { status: 500 });

    const { data: m } = await admin
      .from('mediation_center_committees')
      .select('id, first_name, last_name, citizen_id, verify_token_used_at')
      .eq('verify_token', String(token || '').trim())
      .maybeSingle();

    if (!m) return NextResponse.json({ error: 'ลิงก์ไม่ถูกต้อง' }, { status: 404 });
    if (m.verify_token_used_at) {
      return NextResponse.json({ error: 'ลิงก์นี้ถูกใช้งานไปแล้ว' }, { status: 410 });
    }

    const cleanId = String(citizenId || '').replace(/\D/g, '');
    const cleanPhone = String(phone || '').replace(/\D/g, '');

    if (!isValidThaiCitizenId(cleanId)) {
      return NextResponse.json({ error: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้อง' }, { status: 400 });
    }
    if (!/^0[0-9]{9}$/.test(cleanPhone)) {
      return NextResponse.json({ error: 'เบอร์โทรศัพท์มือถือต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0' }, { status: 400 });
    }

    const existingId = String(m.citizen_id || '').replace(/\D/g, '');
    if (existingId.length === 13 && cleanId !== existingId) {
      return NextResponse.json({ error: 'เลขบัตรประชาชนถูกล็อกแล้ว กรุณาติดต่อเจ้าหน้าที่' }, { status: 403 });
    }

    // ตรวจสอบเลขบัตรซ้ำข้ามคน (PDPA Safe)
    const { data: matches } = await admin
      .from('mediation_center_committees')
      .select('id, first_name, last_name')
      .eq('citizen_id', cleanId)
      .neq('id', m.id)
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

    const { error: uErr } = await admin
      .from('mediation_center_committees')
      .update({
        citizen_id: cleanId,
        phone: cleanPhone,
        verify_token_used_at: new Date().toISOString(),
      })
      .eq('id', m.id);

    if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
