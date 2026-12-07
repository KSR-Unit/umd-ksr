import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

/**
 * รีเซ็ตรหัสผ่านด้วยตนเองสำหรับคณะทำงาน โดยยืนยันเบอร์โทร 10 หลัก + เลขบัตรประชาชน 13 หลัก
 */
export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: 'ไม่พบการตั้งค่า Service Role Key' }, { status: 500 });
    }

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

    if (!rawIden) {
      return NextResponse.json({ error: 'กรุณากรอกเบอร์มือถือ รหัสศูนย์ หรืออีเมล' }, { status: 400 });
    }
    if (!isValidThaiCitizenId(cleanId)) {
      return NextResponse.json({ error: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้อง' }, { status: 400 });
    }
    if (!newPassword || String(newPassword).length < 6) {
      return NextResponse.json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' }, { status: 400 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const isPhone = /^0[0-9]{9}$/.test(cleanDigits);
    let query = admin
      .from('mediation_center_committees')
      .select('auth_user_id')
      .eq('citizen_id', cleanId)
      .not('auth_user_id', 'is', null);

    if (isPhone) {
      query = query.eq('phone', cleanDigits);
    } else if (rawIden.includes('@')) {
      query = query.ilike('email', rawIden);
    }

    const { data: member } = await query.limit(1).maybeSingle();

    if (!member?.auth_user_id) {
      return NextResponse.json(
        { error: 'ไม่พบข้อมูลที่ตรงกับเบอร์โทรและเลขบัตรประชาชนนี้ในระบบ' },
        { status: 404 }
      );
    }

    const { error: uErr } = await admin.auth.admin.updateUserById(member.auth_user_id, {
      password: String(newPassword),
    });

    if (uErr) {
      return NextResponse.json({ error: uErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'รีเซ็ตรหัสผ่านไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
