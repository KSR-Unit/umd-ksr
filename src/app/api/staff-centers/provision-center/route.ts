import { NextRequest, NextResponse } from 'next/server';
import { provisionSingleCenterAccount } from '@/lib/centerAccountProvisioner';
import { canAccessProvince, requireRegistryStaff } from '@/lib/serverAuthGuard';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as { centerIds?: string[] };
    const centerIds = Array.isArray(body.centerIds) ? body.centerIds.filter(Boolean) : [];
    if (centerIds.length === 0) {
      return NextResponse.json({ ok: true, provisioned: 0, createdAccounts: [] });
    }

    const { data: centers, error: cErr } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, center_type_current, province, district, subdistrict, phone, legacy_rowkey, status')
      .in('id', centerIds);

    if (cErr) throw cErr;

    const createdAccounts: Array<{
      center_code: string;
      center_name: string;
      province: string;
      unit_code: string;
      email: string;
      initialPassword: string;
    }> = [];

    for (const c of centers || []) {
      if (!c.center_code || c.status !== 'ขึ้นทะเบียนแล้ว') continue;
      if (!canAccessProvince(profile, c.province)) continue;

      try {
        const res = await provisionSingleCenterAccount(admin, c);
        if (!res.alreadyExists && 'initialPassword' in res.account) {
          createdAccounts.push({
            center_code: c.center_code,
            center_name: c.name || c.center_code,
            province: c.province || '',
            unit_code: res.account.unit_code,
            email: res.account.email,
            initialPassword: res.account.initialPassword,
          });
        }
      } catch {
        // ข้ามเฉพาะศูนย์ที่เกิดข้อผิดพลาดเพื่อไม่ให้ชุดอื่นสะดุด
      }
    }

    return NextResponse.json({ ok: true, provisioned: createdAccounts.length, createdAccounts });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสร้างบัญชีศูนย์' },
      { status: 500 }
    );
  }
}
