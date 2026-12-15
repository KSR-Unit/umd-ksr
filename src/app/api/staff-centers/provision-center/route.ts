import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

/**
 * สร้าง/ซิงก์โปรไฟล์ฝั่งรายงาน (app_user_profiles) อัตโนมัติเมื่อศูนย์ได้รับการขึ้นทะเบียนแล้ว
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ' }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data: userData, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !userData?.user) {
      return NextResponse.json({ error: 'เซสชันหมดอายุ' }, { status: 401 });
    }

    const { data: caller } = await admin
      .from('app_user_profiles')
      .select('role')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (caller?.role !== 'admin' && caller?.role !== 'subadmin') {
      return NextResponse.json({ error: 'ไม่มีสิทธิ์ดำเนินการ' }, { status: 403 });
    }

    const body = (await req.json()) as { centerIds?: string[] };
    const centerIds = Array.isArray(body.centerIds) ? body.centerIds.filter(Boolean) : [];
    if (centerIds.length === 0) {
      return NextResponse.json({ ok: true, provisioned: 0 });
    }

    const { data: centers, error: cErr } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, province, district, subdistrict, phone, legacy_rowkey, status')
      .in('id', centerIds);

    if (cErr) throw cErr;

    let provisioned = 0;
    for (const c of centers || []) {
      if (!c.center_code || c.status !== 'ขึ้นทะเบียนแล้ว') continue;

      const { data: existing } = await admin
        .from('app_user_profiles')
        .select('id')
        .or(`center_code.eq.${c.center_code},unit_code.eq.${c.center_code}`)
        .maybeSingle();

      if (existing) continue;

      const { error: insErr } = await admin.from('app_user_profiles').insert({
        id: crypto.randomUUID(),
        unit_code: c.center_code,
        center_code: c.center_code,
        legacy_center_key: c.legacy_rowkey || null,
        role: 'user',
        status: 'เปิด',
        name: c.name || c.center_code,
        province: c.province || '',
        district: c.district || '',
        subdistrict: c.subdistrict || '',
        phone: c.phone || '',
      });

      if (!insErr) provisioned += 1;
    }

    return NextResponse.json({ ok: true, provisioned });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการซิงก์โปรไฟล์ศูนย์' },
      { status: 500 }
    );
  }
}
