import { NextResponse } from 'next/server';
import { canAccessProvince, requireRegistryStaff } from '@/lib/serverAuthGuard';

function maskCitizenId(raw?: string | null): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length !== 13) return '';
  return `${digits.slice(0, 3)}xxxxxxx${digits.slice(10, 13)}`;
}

/**
 * ดึงเลขบัตรประชาชนของคณะทำงานเฉพาะรายบุคคลเมื่อเจ้าหน้าที่เปิดดูหรือแก้ไข
 * โดยค่าเริ่มต้นจะคืนเฉพาะเลขที่ซ่อนบางส่วน (110xxxxxxx123) และคืนเลขเต็มเฉพาะเมื่อระบุ reveal=1
 */
export async function GET(req: Request) {
  const auth = await requireRegistryStaff(req);
  if ('response' in auth) return auth.response;
  const { admin, profile } = auth;

  const { searchParams } = new URL(req.url);
  const id = (searchParams.get('id') || '').trim();
  const reveal = searchParams.get('reveal') === '1';

  if (!id) {
    return NextResponse.json({ error: 'ไม่พบรหัสคณะทำงาน' }, { status: 400 });
  }

  const { data: member } = await admin
    .from('mediation_center_committees')
    .select('id, center_id, province, citizen_id, term_status')
    .eq('id', id)
    .neq('term_status', 'deleted')
    .maybeSingle();

  if (!member) {
    return NextResponse.json({ error: 'ไม่พบข้อมูลคณะทำงาน' }, { status: 404 });
  }

  let targetProvince = member.province || '';
  if (!targetProvince && member.center_id) {
    const { data: cRow } = await admin
      .from('mediation_centers')
      .select('province')
      .eq('id', member.center_id)
      .maybeSingle();
    targetProvince = cRow?.province || '';
  }

  if (!canAccessProvince(profile, targetProvince)) {
    return NextResponse.json({ error: 'ไม่มีสิทธิ์เข้าถึงข้อมูลคณะทำงานนอกจังหวัดที่รับผิดชอบ' }, { status: 403 });
  }

  const digits = (member.citizen_id || '').replace(/\D/g, '');
  return NextResponse.json({
    id: member.id,
    has_citizen_id: digits.length === 13,
    masked_citizen_id: maskCitizenId(digits),
    ...(reveal ? { citizen_id: digits } : {}),
  });
}
