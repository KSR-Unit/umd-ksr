import { NextResponse } from 'next/server';
import { requireAuthenticatedUser, sanitizePostgrestTerm } from '@/lib/serverAuthGuard';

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

function isPresidentRole(role?: string | null): boolean {
  const r = String(role || '').trim();
  return r.includes('ประธาน') && !r.includes('รองประธาน');
}

async function resolveMyCenter(
  admin: ReturnType<typeof import('@/lib/supabaseAdmin').getSupabaseAdmin>,
  profile: { unit_code?: string | null; center_code?: string | null; legacy_center_key?: string | null },
  committeeCenterId?: string | null,
  committeeLegacyKey?: string | null
) {
  if (committeeCenterId) {
    const { data } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, phone, email, photo_url, status, termination_order_no')
      .eq('id', committeeCenterId)
      .maybeSingle();
    if (data) return data;
  }

  const rowkey = sanitizePostgrestTerm(committeeLegacyKey || profile.legacy_center_key);
  if (rowkey) {
    const { data } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, phone, email, photo_url, status, termination_order_no')
      .eq('legacy_rowkey', rowkey)
      .maybeSingle();
    if (data) return data;
  }

  const code = sanitizePostgrestTerm(profile.center_code || profile.unit_code);
  if (code && !code.toUpperCase().startsWith('CM-')) {
    const { data } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, phone, email, photo_url, status, termination_order_no')
      .eq('center_code', code)
      .maybeSingle();
    if (data) return data;
  }

  return null;
}

export async function GET(req: Request) {
  const auth = await requireAuthenticatedUser(req);
  if ('response' in auth) return auth.response;
  const { admin, user, profile } = auth;

  if (profile.role === 'admin' || profile.role === 'subadmin') {
    return NextResponse.json({
      isStaff: true,
      found: false,
      fullName: profile.name || profile.unit_code || '-',
      role:
        profile.central_group ||
        (profile.role === 'subadmin' ? `เจ้าหน้าที่จังหวัด (${profile.province || '-'})` : 'เจ้าหน้าที่ส่วนกลาง'),
      phone: profile.phone || '',
      email: cleanDisplayEmail(profile.email),
      avatarUrl: profile.avatar_url || '',
      allKsrUrl: process.env.NEXT_PUBLIC_ALL_KSR_URL || 'https://all-ksr.vercel.app',
    });
  }

  const { data: m } = await admin
    .from('mediation_center_committees')
    .select(
      'id, center_id, legacy_center_key, title, first_name, last_name, committee_role, citizen_id, phone, email, photo_url, address_no, moo, village_or_building, road_soi, subdistrict, district, province, postcode, term_status'
    )
    .eq('auth_user_id', user.id)
    .neq('term_status', 'deleted')
    .order('term_status', { ascending: true })
    .limit(1)
    .maybeSingle();

  const centerRow = await resolveMyCenter(admin, profile, m?.center_id, m?.legacy_center_key);
  const isLegacyMain = !String(profile.unit_code || '').startsWith('CM-');
  const isPresident = Boolean((m && isPresidentRole(m.committee_role)) || (!m && isLegacyMain));

  if (!m) {
    return NextResponse.json({
      isStaff: false,
      found: false,
      fullName: centerRow?.name || profile.name || '-',
      role: isLegacyMain ? 'บัญชีกลางประจำศูนย์ (รอประธานยืนยันตัวตนส่วนตัว)' : 'คณะทำงาน',
      phone: '',
      email: cleanDisplayEmail(profile.email),
      photoUrl: '',
      isPresident,
      centerId: centerRow?.id || null,
      centerName: centerRow?.name || profile.name || '',
      centerPhone: centerRow?.phone || '',
      centerEmail: centerRow?.email || '',
    });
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
    isStaff: false,
    found: true,
    committeeId: m.id,
    fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(),
    role: m.committee_role || 'คณะทำงาน',
    maskedCitizenId: mask3x3(m.citizen_id),
    phone: m.phone || '',
    email: cleanDisplayEmail(m.email),
    photoUrl: m.photo_url || '',
    address: addrParts.length > 0 ? addrParts.join(' ') : '-',
    isPresident,
    centerId: centerRow?.id || null,
    centerName: centerRow?.name || '',
    centerPhone: centerRow?.phone || '',
    centerEmail: centerRow?.email || '',
  });
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedUser(req);
  if ('response' in auth) return auth.response;
  const { admin, user, profile } = auth;

  if (profile.role === 'admin' || profile.role === 'subadmin') {
    return NextResponse.json(
      { error: 'บัญชีเจ้าหน้าที่กรุณาแก้ไขข้อมูลโปรไฟล์และรูปภาพที่ระบบ All KSR' },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    phone?: string;
    email?: string;
    photoUrl?: string;
    centerPhone?: string;
    centerEmail?: string;
  };
  const nowIso = new Date().toISOString();

  const { data: m } = await admin
    .from('mediation_center_committees')
    .select('id, center_id, legacy_center_key, committee_role')
    .eq('auth_user_id', user.id)
    .neq('term_status', 'deleted')
    .order('term_status', { ascending: true })
    .limit(1)
    .maybeSingle();

  const committeePatch: Record<string, string | null> = { updated_at: nowIso };
  if (body.phone !== undefined) {
    const cleanPhone = String(body.phone || '').replace(/\D/g, '');
    if (cleanPhone && !/^0[0-9]{9}$/.test(cleanPhone)) {
      return NextResponse.json({ error: 'เบอร์โทรศัพท์มือถือส่วนตัวต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0' }, { status: 400 });
    }
    committeePatch.phone = cleanPhone || null;
  }

  if (body.email !== undefined) {
    const cleanEmail = String(body.email || '').trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: 'รูปแบบอีเมลส่วนตัวไม่ถูกต้อง' }, { status: 400 });
    }
    if (cleanEmail) {
      const { data: dup } = await admin
        .from('mediation_center_committees')
        .select('id')
        .ilike('email', cleanEmail)
        .neq('auth_user_id', user.id)
        .neq('term_status', 'deleted')
        .limit(1)
        .maybeSingle();
      if (dup) {
        return NextResponse.json({ error: 'อีเมลนี้ถูกผูกกับคณะทำงานท่านอื่นในระบบแล้ว' }, { status: 409 });
      }
    }
    committeePatch.email = cleanEmail || null;
  }

  if (body.photoUrl !== undefined) {
    const cleanUrl = String(body.photoUrl || '').trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      return NextResponse.json({ error: 'ลิงก์รูปโปรไฟล์ต้องขึ้นต้นด้วย https://' }, { status: 400 });
    }
    committeePatch.photo_url = cleanUrl || null;
  }

  if (Object.keys(committeePatch).length > 1) {
    if (!m) {
      return NextResponse.json(
        { error: 'บัญชีนี้ยังไม่ได้ผูกกับรายชื่อคณะทำงาน กรุณายืนยันตัวตนผ่านลิงก์ก่อนแก้ไขข้อมูลส่วนตัว' },
        { status: 400 }
      );
    }
    const { error: cmErr } = await admin
      .from('mediation_center_committees')
      .update(committeePatch)
      .eq('id', m.id);
    if (cmErr) {
      return NextResponse.json({ error: `บันทึกข้อมูลส่วนตัวไม่สำเร็จ: ${cmErr.message}` }, { status: 500 });
    }
  }

  // ข้อมูลติดต่อกลางของศูนย์ (mediation_centers): เฉพาะประธานคณะทำงานเท่านั้น
  if (body.centerPhone !== undefined || body.centerEmail !== undefined) {
    const isLegacyMain = !String(profile.unit_code || '').startsWith('CM-');
    const isPresident = Boolean((m && isPresidentRole(m.committee_role)) || (!m && isLegacyMain));
    if (!isPresident) {
      return NextResponse.json(
        { error: 'เฉพาะประธานคณะทำงานเท่านั้นที่สามารถแก้ไขข้อมูลติดต่อกลางของศูนย์ได้' },
        { status: 403 }
      );
    }

    const centerRow = await resolveMyCenter(admin, profile, m?.center_id, m?.legacy_center_key);
    if (!centerRow) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลทะเบียนศูนย์ที่ผูกกับบัญชีนี้' }, { status: 404 });
    }

    const centerPatch: Record<string, string | null> = { updated_at: nowIso };
    if (body.centerPhone !== undefined) {
      const cleanCPhone = String(body.centerPhone || '').replace(/\D/g, '');
      if (cleanCPhone && !/^0[0-9]{8,9}$/.test(cleanCPhone)) {
        return NextResponse.json({ error: 'เบอร์โทรศัพท์กลางของศูนย์ต้องเป็นตัวเลข 9–10 หลักขึ้นต้นด้วย 0' }, { status: 400 });
      }
      centerPatch.phone = cleanCPhone || null;
    }
    if (body.centerEmail !== undefined) {
      const cleanCEmail = String(body.centerEmail || '').trim().toLowerCase();
      if (cleanCEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanCEmail)) {
        return NextResponse.json({ error: 'รูปแบบอีเมลกลางของศูนย์ไม่ถูกต้อง' }, { status: 400 });
      }
      centerPatch.email = cleanCEmail || null;
    }

    const { error: cErr } = await admin
      .from('mediation_centers')
      .update(centerPatch)
      .eq('id', centerRow.id);
    if (cErr) {
      return NextResponse.json({ error: `บันทึกข้อมูลติดต่อกลางศูนย์ไม่สำเร็จ: ${cErr.message}` }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}
