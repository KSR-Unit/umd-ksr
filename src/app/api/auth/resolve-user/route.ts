import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { sanitizePostgrestTerm } from '@/lib/serverAuthGuard';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit('resolve-user-ip', ip, 25, 10 * 60 * 1000);
    if (!ipLimit.allowed) return ipLimit.response;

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

      const { data: members } = await sbAdmin
        .from('mediation_center_committees')
        .select('auth_user_id, term_status')
        .ilike('email', raw)
        .not('auth_user_id', 'is', null)
        .neq('term_status', 'deleted')
        .limit(20);

      const rows = members || [];
      if (rows.length > 0) {
        const authIds = Array.from(new Set(rows.map((r) => String(r.auth_user_id))));
        const { data: profs } = await sbAdmin
          .from('app_user_profiles')
          .select('id, email, status')
          .in('id', authIds);
        const profMap = new Map((profs || []).map((p) => [String(p.id), p]));

        // เลือกบัญชีของคณะทำงานที่ยังดำรงตำแหน่งและเปิดใช้งานก่อนเสมอ
        for (const r of rows) {
          if (r.term_status === 'expired') continue;
          const prof = profMap.get(String(r.auth_user_id));
          if (prof?.email && prof.status === 'เปิด') {
            return NextResponse.json({ email: prof.email, status: prof.status });
          }
        }
        for (const r of rows) {
          const prof = profMap.get(String(r.auth_user_id));
          if (prof?.email) {
            return NextResponse.json({ email: prof.email, status: prof.status || 'ปิด' });
          }
        }
      }

      return NextResponse.json({
        email: raw.toLowerCase(),
        status: 'เปิด',
      });
    }

    const safeRaw = sanitizePostgrestTerm(raw);
    const { data, error } = await sbAdmin
      .from('app_user_profiles')
      .select('email, status')
      .or(`unit_code.ilike.${safeRaw},email.ilike.${safeRaw}@%`)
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
