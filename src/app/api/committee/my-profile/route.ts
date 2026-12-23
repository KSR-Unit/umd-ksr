import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/serverAuthGuard';

function mask3x3(raw?: string | null): string {
  const d = (raw || '').replace(/\D/g, '');
  if (d.length !== 13) return 'ยังไม่ระบุ';
  return `${d.slice(0, 3)}xxxxxxx${d.slice(10, 13)}`;
}

function cleanDisplayEmail(raw?: string | null): string {
  const e = (raw || '').trim();
  if (!e || e.toLowerCase().endsWith('@umd.ksr.local')) return '';
  return e;
}

export async function GET(req: Request) {
  const auth = await requireAuthenticatedUser(req);
  if ('response' in auth) return auth.response;
  const { admin, user } = auth;

  // ใช้ user.id จาก JWT ที่ผ่านการตรวจสอบเสมอ ป้องกันการอ่านโปรไฟล์ข้ามบัญชี
  const userId = user.id;

  const { data: m } = await admin
    .from('mediation_center_committees')
    .select(
      'id, title, first_name, last_name, committee_role, citizen_id, phone, email, address_no, moo, village_or_building, road_soi, subdistrict, district, province, postcode'
    )
    .eq('auth_user_id', userId)
    .neq('term_status', 'deleted')
    .limit(1)
    .maybeSingle();

  if (!m) {
    return NextResponse.json({ found: false, email: cleanDisplayEmail(auth.profile.email) });
  }

  const isBkk = (m.province || '').includes('กรุงเทพ');
  const addrParts = [
    m.address_no,
    m.moo ? `หมู่ ${m.moo}` : '',
    m.village_or_building,
    m.road_soi,
    m.subdistrict ? `${isBkk ? 'แขวง' : 'ต.'}${m.subdistrict}` : '',
    m.district ? `${isBkk ? 'เขต' : 'อ.'}${m.district}` : '',
    m.province && m.province !== 'ไม่ระบุ' ? (isBkk ? m.province : `จ.${m.province}`) : '',
    m.postcode,
  ].filter(Boolean);

  return NextResponse.json({
    found: true,
    committeeId: m.id,
    fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(),
    role: m.committee_role || 'คณะทำงาน',
    maskedCitizenId: mask3x3(m.citizen_id),
    phone: m.phone || '',
    email: cleanDisplayEmail(m.email),
    address: addrParts.length > 0 ? addrParts.join(' ') : '-',
  });
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req);
  if ('response' in auth) return auth.response;
  const { admin, user } = auth;

  const userId = user.id;
  const body = await req.json();

  const committeePatch: Record<string, any> = { updated_at: new Date().toISOString() };
  const profilePatch: Record<string, any> = { updated_at: new Date().toISOString() };

  if (body.phone !== undefined) {
    const cleanPhone = String(body.phone || '').replace(/\D/g, '');
    if (cleanPhone && !/^0[0-9]{9}$/.test(cleanPhone)) {
      return NextResponse.json({ error: 'เบอร์โทรศัพท์มือถือต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0' }, { status: 400 });
    }
    committeePatch.phone = cleanPhone || null;
    profilePatch.phone = cleanPhone || null;
  }

  if (body.email !== undefined) {
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'รูปแบบอีเมลไม่ถูกต้อง' }, { status: 400 });
    }
    if (cleanEmail) {
      const { data: dup } = await admin
        .from('mediation_center_committees')
        .select('id')
        .ilike('email', cleanEmail)
        .neq('auth_user_id', userId)
        .neq('term_status', 'deleted')
        .limit(1)
        .maybeSingle();
      if (dup) {
        return NextResponse.json({ error: 'อีเมลนี้ถูกผูกกับผู้ใช้งานท่านอื่นในระบบแล้ว' }, { status: 409 });
      }
    }
    committeePatch.email = cleanEmail || null;
  }

  if (Object.keys(profilePatch).length > 1) {
    await admin.from('app_user_profiles').update(profilePatch).eq('id', userId);
  }

  if (Object.keys(committeePatch).length > 1) {
    await admin.from('mediation_center_committees').update(committeePatch).eq('auth_user_id', userId);
  }

  return NextResponse.json({ ok: true });
}
