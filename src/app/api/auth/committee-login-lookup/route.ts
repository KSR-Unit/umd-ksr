import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

/**
 * แปลงเบอร์มือถือ 10 หลัก หรือเลขบัตรประชาชน 13 หลัก เป็น Email สำหรับเข้าสู่ระบบของคณะทำงาน
 * เลือกบัญชีที่กำลังดำรงตำแหน่งและเปิดใช้งาน (status = 'เปิด') เป็นลำดับแรก
 * เพื่อป้องกันกรณีบุคคลเดิมเคยพ้นวาระจากศูนย์อื่นแล้วมาดำรงตำแหน่งในศูนย์ใหม่
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit('committee-lookup-ip', ip, 20, 10 * 60 * 1000);
    if (!ipLimit.allowed) return ipLimit.response;

    const { identifier } = await req.json();
    const digits = String(identifier || '').replace(/\D/g, '');
    if (digits.length !== 10 && digits.length !== 13) {
      return NextResponse.json({ email: null });
    }

    const admin = getSupabaseAdmin();
    const col = digits.length === 13 ? 'citizen_id' : 'phone';

    const { data: members } = await admin
      .from('mediation_center_committees')
      .select('auth_user_id, term_status')
      .eq(col, digits)
      .not('auth_user_id', 'is', null)
      .neq('term_status', 'deleted')
      .limit(20);

    const rows = members || [];
    if (rows.length === 0) {
      return NextResponse.json({ email: null });
    }

    const allAuthIds = Array.from(new Set(rows.map((r) => String(r.auth_user_id))));
    const { data: profiles } = await admin
      .from('app_user_profiles')
      .select('id, email, status')
      .in('id', allAuthIds);

    const profMap = new Map((profiles || []).map((p) => [String(p.id), p]));

    // 1. ลำดับแรก: คณะทำงานที่ยังดำรงตำแหน่ง (ไม่ expired) และบัญชีสถานะ "เปิด"
    for (const r of rows) {
      if (r.term_status === 'expired') continue;
      const prof = profMap.get(String(r.auth_user_id));
      if (prof?.email && prof.status === 'เปิด') {
        return NextResponse.json({ email: prof.email });
      }
    }

    // 2. หากไม่มีบัญชีที่เปิดอยู่เลย ให้คืนอีเมลบัญชีที่ถูกปิด เพื่อให้หน้าล็อกอินแจ้งเหตุผลว่าบัญชีถูกปิดชัดเจน
    for (const r of rows) {
      const prof = profMap.get(String(r.auth_user_id));
      if (prof?.email) {
        return NextResponse.json({ email: prof.email });
      }
    }

    return NextResponse.json({ email: null });
  } catch {
    return NextResponse.json({ email: null });
  }
}
