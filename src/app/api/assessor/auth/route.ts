import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import {
  buildSessionSetCookieHeader,
  signAssessorSession,
  verifyAssessorSessionCookie,
  verifyPin,
} from '@/lib/assessorAuth';

// กันการเดา PIN แบบง่ายต่อ token (สูงสุด 8 ครั้งต่อ 15 นาที)
const failTracker = new Map<string, { count: number; resetAt: number }>();

export async function GET(req: Request) {
  const session = verifyAssessorSessionCookie(req);
  if (!session) return NextResponse.json({ authenticated: false }, { status: 200 });

  const admin = getSupabaseAdmin();
  const { data: assessor } = await admin
    .from('mediation_award_assessors')
    .select('id, full_name, organization, round_year, status, expires_at')
    .eq('id', session.assessorId)
    .maybeSingle();

  if (!assessor || assessor.status !== 'active' || new Date(assessor.expires_at).getTime() < Date.now()) {
    const res = NextResponse.json({ authenticated: false }, { status: 200 });
    res.headers.set('Set-Cookie', buildSessionSetCookieHeader('', true));
    return res;
  }

  return NextResponse.json({
    authenticated: true,
    assessor: {
      id: assessor.id,
      full_name: assessor.full_name,
      organization: assessor.organization,
      round_year: assessor.round_year,
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { token?: string; pin?: string };
    const token = String(body.token || '').trim();
    const pin = String(body.pin || '').replace(/\D/g, '').trim();

    if (!token || pin.length !== 6) {
      return NextResponse.json({ error: 'กรุณาระบุลิงก์เชิญและรหัสผ่าน 6 หลักให้ครบถ้วน' }, { status: 400 });
    }

    const now = Date.now();
    const track = failTracker.get(token);
    if (track && track.resetAt > now && track.count >= 8) {
      return NextResponse.json({ error: 'กรอกรหัสผิดเกินกำหนด กรุณารอ 15 นาทีหรือติดต่อเจ้าหน้าที่' }, { status: 429 });
    }

    const admin = getSupabaseAdmin();
    const { data: assessor } = await admin
      .from('mediation_award_assessors')
      .select('id, full_name, organization, round_year, pin_hash, status, expires_at')
      .eq('invite_token', token)
      .maybeSingle();

    if (!assessor) {
      return NextResponse.json({ error: 'ไม่พบลิงก์เชิญคณะอนุกรรมการนี้ในระบบ' }, { status: 404 });
    }
    if (assessor.status !== 'active') {
      return NextResponse.json({ error: 'ลิงก์นี้ถูกระงับการใช้งานแล้ว กรุณาติดต่อเจ้าหน้าที่' }, { status: 403 });
    }
    if (new Date(assessor.expires_at).getTime() < now) {
      return NextResponse.json({ error: 'ลิงก์เชิญหมดอายุแล้ว กรุณาขอให้เจ้าหน้าที่ออกรหัสใหม่' }, { status: 403 });
    }

    if (!verifyPin(pin, assessor.pin_hash)) {
      const nextCount = track && track.resetAt > now ? track.count + 1 : 1;
      failTracker.set(token, { count: nextCount, resetAt: track && track.resetAt > now ? track.resetAt : now + 15 * 60 * 1000 });
      return NextResponse.json({ error: 'รหัสผ่าน 6 หลักไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' }, { status: 401 });
    }

    failTracker.delete(token);
    await admin
      .from('mediation_award_assessors')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', assessor.id);

    const cookieVal = signAssessorSession(assessor.id, assessor.round_year);
    const res = NextResponse.json({
      ok: true,
      assessor: {
        id: assessor.id,
        full_name: assessor.full_name,
        organization: assessor.organization,
        round_year: assessor.round_year,
      },
    });
    res.headers.set('Set-Cookie', buildSessionSetCookieHeader(cookieVal, false));
    return res;
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ' }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.headers.set('Set-Cookie', buildSessionSetCookieHeader('', true));
  return res;
}
