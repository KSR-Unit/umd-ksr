import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * สรุปจำนวนเคส พ.ร.บ. 2562 (ตกลงกันได้ / ตกลงกันไม่ได้) รายศูนย์ สำหรับเดือน/ปีที่เลือก
 */
export async function GET(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return NextResponse.json({ breakdown: {} });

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

    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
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
        if (!breakdown[r.user_id]) breakdown[r.user_id] = { success: 0, fail: 0 };
        const resText = String(r.case_final || '').trim();
        if (resText === 'ตกลงกันได้') breakdown[r.user_id].success += 1;
        else if (resText === 'ตกลงกันไม่ได้') breakdown[r.user_id].fail += 1;
      }
      if (data.length < 1000) break;
    }

    return NextResponse.json({ breakdown });
  } catch {
    return NextResponse.json({ breakdown: {} });
  }
}
