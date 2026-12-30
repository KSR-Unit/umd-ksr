import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/serverAuthGuard';

/**
 * สรุปจำนวนเคส พ.ร.บ. 2562 (ตกลงกันได้ / ตกลงกันไม่ได้) รายศูนย์ สำหรับเดือน/ปีที่เลือก
 * สงวนสิทธิ์เฉพาะเจ้าหน้าที่ (admin / subadmin) ที่เข้าสู่ระบบแล้วเท่านั้น
 */
export async function GET(req: Request) {
  try {
    const auth = await requireAuthenticatedUser(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    if (profile.role !== 'admin' && profile.role !== 'subadmin') {
      return NextResponse.json({ error: 'สงวนสิทธิ์เฉพาะเจ้าหน้าที่เท่านั้น' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const month = parseInt(searchParams.get('month') || '', 10);
    const yearBE = parseInt(searchParams.get('year') || '', 10);
    if (!month || !yearBE || month < 1 || month > 12) {
      return NextResponse.json({ breakdown: {} });
    }

    const yearCE = yearBE - 543;
    const startDt = `${yearCE}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(yearCE, month, 0).getDate();
    const endDt = `${yearCE}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    let allowedUserIds: Set<string> | null = null;
    if (profile.role === 'subadmin') {
      const prov = String(profile.province || '').trim();
      if (!prov) return NextResponse.json({ breakdown: {} });
      const { data: provUsers } = await admin
        .from('app_user_profiles')
        .select('id')
        .eq('province', prov);
      allowedUserIds = new Set((provUsers || []).map((u) => String(u.id)));
      if (allowedUserIds.size === 0) return NextResponse.json({ breakdown: {} });
    }

    const breakdown: Record<string, { success: number; fail: number }> = {};

    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin
        .from('dispute_ems_reports')
        .select('user_id, case_final')
        .eq('status', 'Active')
        .gte('end_date_mediation', startDt)
        .lte('end_date_mediation', endDt)
        .range(from, from + 999);

      if (error || !data || data.length === 0) break;
      for (const r of data) {
        if (!r.user_id) continue;
        if (allowedUserIds && !allowedUserIds.has(String(r.user_id))) continue;
        if (!breakdown[r.user_id]) breakdown[r.user_id] = { success: 0, fail: 0 };
        const resText = String(r.case_final || '').trim();
        if (resText === 'ตกลงกันได้') breakdown[r.user_id].success += 1;
        else if (resText === 'ตกลงกันไม่ได้') breakdown[r.user_id].fail += 1;
      }
      if (data.length < 1000) break;
    }

    return NextResponse.json({ breakdown }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'ไม่สามารถดึงข้อมูลสรุปคดีได้' }, { status: 500 });
  }
}
