import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function mask3x3(raw?: string | null): string {
  const d = (raw || '').replace(/\D/g, '');
  if (d.length !== 13) return 'ยังไม่ระบุ';
  return `${d.slice(0, 3)}xxxxxxx${d.slice(10, 13)}`;
}

export async function GET(req: Request) {
  const userId = new URL(req.url).searchParams.get('userId')?.trim();
  if (!userId) return NextResponse.json({ error: 'missing userId' }, { status: 400 });

  const admin = getAdmin();
  if (!admin) return NextResponse.json({ error: 'Server config error' }, { status: 500 });

  const { data: m } = await admin
    .from('mediation_center_committees')
    .select('id, title, first_name, last_name, committee_role, citizen_id, phone')
    .eq('auth_user_id', userId)
    .limit(1)
    .maybeSingle();

  if (!m) return NextResponse.json({ found: false });

  return NextResponse.json({
    found: true,
    committeeId: m.id,
    fullName: `${m.title || ''}${m.first_name || ''} ${m.last_name || ''}`.trim(),
    role: m.committee_role || 'คณะทำงาน',
    maskedCitizenId: mask3x3(m.citizen_id),
    phone: m.phone || '',
    address: '-',
  });
}

export async function POST(req: Request) {
  const { userId, phone } = await req.json();
  const cleanPhone = String(phone || '').replace(/\D/g, '');
  if (cleanPhone && !/^0[0-9]{9}$/.test(cleanPhone)) {
    return NextResponse.json({ error: 'เบอร์โทรศัพท์มือถือต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0' }, { status: 400 });
  }

  const admin = getAdmin();
  if (!admin) return NextResponse.json({ error: 'Server config error' }, { status: 500 });

  await admin
    .from('app_user_profiles')
    .update({ phone: cleanPhone || null, updated_at: new Date().toISOString() })
    .eq('id', userId);

  await admin
    .from('mediation_center_committees')
    .update({ phone: cleanPhone || null })
    .eq('auth_user_id', userId);

  return NextResponse.json({ ok: true });
}
