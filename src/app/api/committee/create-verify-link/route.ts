import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * สร้างลิงก์แบบใช้ครั้งเดียว (One-time Token) ให้คณะทำงานกรอกเลขบัตรฯ และเบอร์โทรด้วยตนเอง
 */
export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: 'ไม่พบการตั้งค่า Service Role Key' }, { status: 500 });
    }

    const { committeeId } = await req.json();
    if (!committeeId) {
      return NextResponse.json({ error: 'ไม่พบรหัสคณะทำงาน' }, { status: 400 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const token = crypto.randomUUID().replace(/-/g, '');
    const { error } = await admin
      .from('mediation_center_committees')
      .update({ verify_token: token, verify_token_used_at: null })
      .eq('id', committeeId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, token, path: `/verify-committee/${token}` });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'สร้างลิงก์ไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
