import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

export async function POST(request: Request) {
  try {
    const { identifier } = (await request.json()) as { identifier?: string };
    const raw = (identifier || '').trim();
    if (!raw) {
      return NextResponse.json({ error: 'กรุณาระบุรหัสศูนย์หรืออีเมล' }, { status: 400 });
    }

    const sbAdmin = getSupabaseAdmin();

    if (raw.includes('@')) {
      const { data } = await sbAdmin
        .from('app_user_profiles')
        .select('email, status')
        .ilike('email', raw)
        .maybeSingle();

      if (data?.email) {
        return NextResponse.json({ email: data.email, status: data.status || 'เปิด' });
      }

      const { data: member } = await sbAdmin
        .from('mediation_center_committees')
        .select('auth_user_id')
        .ilike('email', raw)
        .not('auth_user_id', 'is', null)
        .limit(1)
        .maybeSingle();

      if (member?.auth_user_id) {
        const { data: prof } = await sbAdmin
          .from('app_user_profiles')
          .select('email, status')
          .eq('id', member.auth_user_id)
          .maybeSingle();
        if (prof?.email) {
          return NextResponse.json({ email: prof.email, status: prof.status || 'เปิด' });
        }
      }

      return NextResponse.json({
        email: raw.toLowerCase(),
        status: 'เปิด',
      });
    }

    const { data, error } = await sbAdmin
      .from('app_user_profiles')
      .select('email, status')
      .or(`unit_code.ilike.${raw},email.ilike.${raw}@%`)
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: 'ไม่พบรหัสศูนย์หรือชื่อผู้ใช้งานนี้ในระบบ' }, { status: 404 });
    }

    return NextResponse.json({ email: data.email, status: data.status });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการตรวจสอบบัญชี';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
