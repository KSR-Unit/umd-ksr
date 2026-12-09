import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

/**
 * ตรวจสอบรายชื่อผู้ไกล่เกลี่ยจากฐานข้อมูลผู้ไกล่เกลี่ย (ถ้ามี)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const citizenId = (searchParams.get('citizen_id') || '').replace(/\D/g, '');
  const firstName = (searchParams.get('first_name') || '').trim();
  const lastName = (searchParams.get('last_name') || '').trim();

  if (!citizenId && (!firstName || !lastName)) {
    return NextResponse.json({ found: false });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ found: false });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ตรวจสอบจากตารางผู้ไกล่เกลี่ย (รองรับทั้ง mediator_profiles และ mediators)
  for (const table of ['mediator_profiles', 'mediators'] as const) {
    try {
      let q = admin.from(table).select('*').limit(1);
      if (citizenId.length === 13) {
        q = q.eq('citizen_id', citizenId);
      } else {
        q = q.eq('first_name', firstName).eq('last_name', lastName);
      }
      const { data, error } = await q.maybeSingle();
      if (!error && data) {
        return NextResponse.json({
          found: true,
          training_batch: data.training_batch || data.batch_no || '',
          certificate_no: data.certificate_no || data.mediator_reg_no || '',
          training_organizer: data.training_organizer || data.unit_training || 'กรมคุ้มครองสิทธิและเสรีภาพ',
        });
      }
    } catch {
      // ข้ามตารางที่ไม่มีอยู่
    }
  }

  return NextResponse.json({ found: false });
}
