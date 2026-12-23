import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';

/**
 * ตรวจสอบรายชื่อผู้ไกล่เกลี่ยและประวัติคณะทำงานเดิมจากเลขบัตร 13 หลัก หรือชื่อ-สกุล
 * บังคับยืนยันสิทธิ์เจ้าหน้าที่ทะเบียนศูนย์ก่อนทุกครั้งตามหลัก PDPA
 */
export async function GET(req: Request) {
  const auth = await requireRegistryStaff(req);
  if ('response' in auth) return auth.response;
  const { admin } = auth;

  const { searchParams } = new URL(req.url);
  const citizenId = (searchParams.get('citizen_id') || '').replace(/\D/g, '');
  const firstName = (searchParams.get('first_name') || '').trim();
  const lastName = (searchParams.get('last_name') || '').trim();

  if (citizenId.length !== 13 && (!firstName || !lastName)) {
    return NextResponse.json({ found: false });
  }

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
          source: 'mediator',
          title: data.title || '',
          first_name: data.first_name || '',
          last_name: data.last_name || '',
          phone: data.phone || '',
          is_trained_mediator: true,
          training_batch: data.training_batch || data.batch_no || '',
          certificate_no: data.certificate_no || data.mediator_reg_no || '',
          training_organizer: data.training_organizer || data.unit_training || 'กรมคุ้มครองสิทธิและเสรีภาพ',
        });
      }
    } catch {
      // ข้ามตารางที่ไม่มีอยู่
    }
  }

  if (citizenId.length === 13) {
    const { data: prev } = await admin
      .from('mediation_center_committees')
      .select(
        'title, first_name, last_name, phone, social_position, is_trained_mediator, is_trained_center_committee, training_batch, certificate_no, training_organizer'
      )
      .eq('citizen_id', citizenId)
      .neq('term_status', 'deleted')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (prev) {
      return NextResponse.json({
        found: true,
        source: 'committee_history',
        title: prev.title || '',
        first_name: prev.first_name || '',
        last_name: prev.last_name || '',
        phone: prev.phone || '',
        social_position: prev.social_position || '',
        is_trained_mediator: Boolean(prev.is_trained_mediator),
        is_trained_center_committee: Boolean(prev.is_trained_center_committee),
        training_batch: prev.training_batch || '',
        certificate_no: prev.certificate_no || '',
        training_organizer: prev.training_organizer || '',
      });
    }
  }

  return NextResponse.json({ found: false });
}
