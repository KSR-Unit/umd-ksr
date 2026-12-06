import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * ตรวจสอบเลขบัตรประชาชนซ้ำข้ามศูนย์: หากมีในระบบแล้ว ชื่อ-นามสกุลต้องตรงกัน
 */
export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ error: 'ไม่พบการตั้งค่า Service Role Key' }, { status: 500 });
    }

    const { committeeId, citizenId, firstName, lastName } = await req.json();
    const cleanId = String(citizenId || '').replace(/\D/g, '');
    if (cleanId.length !== 13) {
      return NextResponse.json({ conflict: false });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: matches } = await admin
      .from('mediation_center_committees')
      .select('id, first_name, last_name')
      .eq('citizen_id', cleanId)
      .neq('id', committeeId)
      .limit(5);

    const norm = (s?: string | null) => (s || '').trim();
    const mismatch = (matches || []).find(
      (m) => norm(m.first_name) !== norm(firstName) || norm(m.last_name) !== norm(lastName)
    );

    if (mismatch) {
      return NextResponse.json({
        conflict: true,
        existingName: `${norm(mismatch.first_name)} ${norm(mismatch.last_name)}`.trim(),
        currentName: `${norm(firstName)} ${norm(lastName)}`.trim(),
        message: `เลขบัตรประชาชนนี้ถูกใช้กับชื่อ "${norm(mismatch.first_name)} ${norm(mismatch.last_name)}" ในระบบแล้ว กรุณาติดต่อเจ้าหน้าที่เพื่อตรวจสอบ`,
      });
    }

    return NextResponse.json({ conflict: false });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ตรวจสอบเลขบัตรไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
