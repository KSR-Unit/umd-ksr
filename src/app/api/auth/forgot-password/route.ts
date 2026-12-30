import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

/**
 * รีเซ็ตรหัสผ่านด้วยตนเองสำหรับคณะทำงานระดับศูนย์ (role = 'user' เท่านั้น)
 * บังคับยืนยันทั้ง 2 ปัจจัยพร้อมกัน:
 * (1) เลขบัตรประชาชน 13 หลักที่ผ่านสูตรตรวจสอบกรมการปกครอง
 * (2) เบอร์มือถือ 10 หลักขึ้นต้นด้วย 0 หรืออีเมลจริงที่ผูกไว้กับรายชื่อคณะทำงาน
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit('forgot-password-ip', ip, 8, 15 * 60 * 1000);
    if (!ipLimit.allowed) return ipLimit.response;

    const { phone, identifier, citizenId, newPassword } = await req.json();
    let rawIden = String(phone || identifier || '').trim();
    let rawCid = String(citizenId || '').trim();
    const d1 = rawIden.replace(/\D/g, '');
    const d2 = rawCid.replace(/\D/g, '');
    if (d1.length === 13 && d2.length === 10) {
      [rawIden, rawCid] = [rawCid, rawIden];
    }

    const cleanDigits = rawIden.replace(/\D/g, '');
    const cleanId = rawCid.replace(/\D/g, '');
    const isPhone = /^0[0-9]{9}$/.test(cleanDigits) && !rawIden.includes('@');
    const cleanEmail = rawIden.toLowerCase();
    const isEmail =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) &&
      !cleanEmail.endsWith('@umd.ksr.local');

    if (!isPhone && !isEmail) {
      return NextResponse.json(
        { error: 'กรุณากรอกเบอร์โทรศัพท์มือถือ 10 หลักขึ้นต้นด้วย 0 หรืออีเมลจริงที่ผูกไว้กับบัญชี' },
        { status: 400 }
      );
    }
    if (!isValidThaiCitizenId(cleanId)) {
      return NextResponse.json({ error: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้องตามสูตรตรวจสอบ' }, { status: 400 });
    }
    if (!newPassword || String(newPassword).length < 6) {
      return NextResponse.json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();

    let query = admin
      .from('mediation_center_committees')
      .select('auth_user_id')
      .eq('citizen_id', cleanId)
      .not('auth_user_id', 'is', null)
      .neq('term_status', 'deleted')
      .neq('term_status', 'expired');

    if (isPhone) {
      query = query.eq('phone', cleanDigits);
    } else {
      query = query.ilike('email', cleanEmail);
    }

    const { data: member } = await query.limit(1).maybeSingle();
    if (!member?.auth_user_id) {
      return NextResponse.json(
        { error: 'ไม่พบข้อมูลคณะทำงานที่ตรงกับเบอร์โทร/อีเมล และเลขบัตรประชาชนนี้ในระบบ' },
        { status: 404 }
      );
    }

    const { data: prof } = await admin
      .from('app_user_profiles')
      .select('id, role, status')
      .eq('id', member.auth_user_id)
      .maybeSingle();

    if (!prof || prof.role !== 'user' || prof.status !== 'เปิด') {
      return NextResponse.json(
        { error: 'บัญชีนี้ไม่สามารถรีเซ็ตรหัสผ่านผ่านช่องทางนี้ได้ กรุณาติดต่อเจ้าหน้าที่' },
        { status: 403 }
      );
    }

    const { error: uErr } = await admin.auth.admin.updateUserById(member.auth_user_id, {
      password: String(newPassword),
    });

    if (uErr) {
      return NextResponse.json({ error: uErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      message: 'ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว สามารถเข้าสู่ระบบได้ทันที',
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'รีเซ็ตรหัสผ่านไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
