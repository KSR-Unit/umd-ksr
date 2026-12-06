import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';

/**
 * อัปเดตเลขบัตรประชาชนและเบอร์โทรของคณะทำงาน (ข้าม RLS อย่างปลอดภัยพร้อมตรวจ Checksum)
 */
export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: 'ไม่พบการตั้งค่า Service Role Key' }, { status: 500 });
    }

    const { committeeId, citizenId, phone } = await req.json();
    if (!committeeId) {
      return NextResponse.json({ error: 'ไม่พบรหัสคณะทำงาน' }, { status: 400 });
    }

    const cleanId = String(citizenId || '').replace(/\D/g, '');
    if (cleanId && !isValidThaiCitizenId(cleanId)) {
      return NextResponse.json({ error: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้อง' }, { status: 400 });
    }

    const cleanPhone = String(phone || '').trim();
    if (cleanPhone && !/^0[0-9]{9}$/.test(cleanPhone.replace(/\D/g, ''))) {
      return NextResponse.json({ error: 'เบอร์โทรศัพท์มือถือต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0' }, { status: 400 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: existing } = await admin
      .from('mediation_center_committees')
      .select('citizen_id')
      .eq('id', committeeId)
      .maybeSingle();

    const existingId = String(existing?.citizen_id || '').replace(/\D/g, '');
    if (existingId.length === 13 && cleanId !== existingId) {
      return NextResponse.json(
        { error: 'เลขบัตรประชาชนถูกล็อกแล้ว กรุณาติดต่อเจ้าหน้าที่เพื่อแก้ไข' },
        { status: 403 }
      );
    }

    const { error } = await admin
      .from('mediation_center_committees')
      .update({
        citizen_id: cleanId || null,
        phone: cleanPhone ? cleanPhone.replace(/\D/g, '') : null,
      })
      .eq('id', committeeId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกข้อมูลไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
