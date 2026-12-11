import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * API สำหรับ Admin สั่งรีเซ็ตและซิงค์ข้อมูลจากฝั่งหลักไปยัง UMD Training ผ่าน GitHub Actions
 */
export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: 'ไม่พบการตั้งค่า Supabase Service Role Key' }, { status: 500 });
    }

    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' }, { status: 401 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userRes, error: uErr } = await admin.auth.getUser(token);
    if (uErr || !userRes.user) {
      return NextResponse.json({ error: 'Token ไม่ถูกต้องหรือหมดอายุ' }, { status: 401 });
    }

    const { data: profile } = await admin
      .from('app_user_profiles')
      .select('role')
      .eq('id', userRes.user.id)
      .maybeSingle();

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น' }, { status: 403 });
    }

    const ghToken = process.env.GITHUB_SYNC_TOKEN;
    const ghRepo = process.env.GITHUB_SYNC_REPO || 'KSR-Unit/umd-ksr';
    if (!ghToken) {
      return NextResponse.json(
        { error: 'ยังไม่ได้ตั้งค่า GITHUB_SYNC_TOKEN ในระบบ' },
        { status: 400 }
      );
    }

    // เคลียร์ข้อมูลทดลองในฝั่ง Training ก่อนซิงค์ใหม่จากฝั่งหลัก
    await admin.from('mediation_center_assessments').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await admin.from('mediation_center_committees').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await admin.from('mediation_centers').delete().neq('id', '00000000-0000-0000-0000-000000000000');

    const ghRes = await fetch(
      `https://api.github.com/repos/${ghRepo}/actions/workflows/sync-training-data.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ghToken}`,
          Accept: 'application/vnd.github+json',
        },
        body: JSON.stringify({ ref: 'training' }),
      }
    );

    if (!ghRes.ok) {
      const txt = await ghRes.text();
      return NextResponse.json({ error: `สั่งรีเซ็ต Training ไม่สำเร็จ: ${txt}` }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      message: 'ส่งคำสั่งรีเซ็ตและซิงค์ข้อมูลฝั่ง Training แล้ว (กำลังทำงานเบื้องหลัง 1-2 นาที)',
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการรีเซ็ต Training' },
      { status: 500 }
    );
  }
}
