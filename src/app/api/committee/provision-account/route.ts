import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: 'ไม่พบการตั้งค่า Service Role Key' }, { status: 500 });
    }

    const { committeeId, unitCode, centerName, reset } = await req.json();
    if (!committeeId || !unitCode) {
      return NextResponse.json({ error: 'ข้อมูลไม่ครบถ้วน (committeeId / unitCode)' }, { status: 400 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: member, error: mErr } = await admin
      .from('mediation_center_committees')
      .select('id, title, first_name, last_name, auth_user_id')
      .eq('id', committeeId)
      .single();

    if (mErr || !member) {
      return NextResponse.json({ error: 'ไม่พบรายชื่อคณะทำงาน' }, { status: 404 });
    }
    const shortId = String(committeeId).replace(/-/g, '').slice(0, 6);
    const cleanUnit = String(unitCode).toLowerCase().replace(/[^a-z0-9]/g, '');
    const loginEmail = `${cleanUnit}-${shortId}@umd.ksr.local`;
    const initialPassword = `ksr${shortId}`;
    const fullName = `${member.title || ''}${member.first_name || ''} ${member.last_name || ''}`.trim() || centerName || unitCode;

    if (member.auth_user_id) {
      if (!reset) {
        return NextResponse.json({ ok: true, alreadyExists: true });
      }
      const { data: uData, error: rErr } = await admin.auth.admin.updateUserById(member.auth_user_id, {
        password: initialPassword,
      });
      if (rErr) {
        return NextResponse.json({ error: rErr.message }, { status: 500 });
      }
      return NextResponse.json({
        ok: true,
        isReset: true,
        username: uData.user?.email || loginEmail,
        initialPassword,
        fullName,
      });
    }

    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email: loginEmail,
      password: initialPassword,
      email_confirm: true,
      user_metadata: { full_name: fullName, unit_code: unitCode, role: 'user' },
    });

    let userId = created?.user?.id || null;
    if (cErr) {
      if (!cErr.message.toLowerCase().includes('already')) {
        return NextResponse.json({ error: cErr.message || 'สร้างบัญชี Auth ไม่สำเร็จ' }, { status: 500 });
      }
      const { data: listRes } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const existing = listRes?.users?.find((u) => u.email?.toLowerCase() === loginEmail.toLowerCase());
      if (!existing) {
        return NextResponse.json({ error: cErr.message }, { status: 500 });
      }
      userId = existing.id;
      await admin.auth.admin.updateUserById(userId, { password: initialPassword });
    }

    if (!userId) {
      return NextResponse.json({ error: 'สร้างบัญชี Auth ไม่สำเร็จ' }, { status: 500 });
    }

    const { error: pErr } = await admin.from('app_user_profiles').upsert({
      id: userId,
      email: loginEmail,
      unit_code: unitCode,
      name: fullName,
      role: 'user',
    });

    if (pErr) {
      return NextResponse.json({ error: `บันทึกโปรไฟล์ไม่สำเร็จ: ${pErr.message}` }, { status: 500 });
    }

    const { error: uErr } = await admin
      .from('mediation_center_committees')
      .update({ auth_user_id: userId })
      .eq('id', committeeId);

    if (uErr) {
      return NextResponse.json({ error: uErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      username: loginEmail,
      initialPassword,
      fullName,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้างบัญชี' },
      { status: 500 }
    );
  }
}
