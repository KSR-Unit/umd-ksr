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
  const citizenId = (searchParams.get('citizen_id') || searchParams.get('citizenId') || '').replace(/\D/g, '');
  const firstName = (searchParams.get('first_name') || '').trim();
  const lastName = (searchParams.get('last_name') || '').trim();

  if (citizenId.length !== 13 && (!firstName || !lastName)) {
    return NextResponse.json({ found: false });
  }

  // 1. ค้นจากประวัติคณะทำงานในระบบ (มีข้อมูลที่อยู่ วุฒิบัตร และตำแหน่งทางสังคมครบที่สุด)
  if (citizenId.length === 13) {
    const { data: prev } = await admin
      .from('mediation_center_committees')
      .select(
        'title, first_name, last_name, phone, email, social_position, address_no, moo, village_or_building, road_soi, subdistrict, district, province, postcode, is_trained_mediator, is_trained_center_committee, training_batch, certificate_no, training_organizer'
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
        email: prev.email || '',
        social_position: prev.social_position || '',
        address_no: prev.address_no || '',
        moo: prev.moo || '',
        village_or_building: prev.village_or_building || '',
        road_soi: prev.road_soi || '',
        subdistrict: prev.subdistrict || '',
        district: prev.district || '',
        province: prev.province || '',
        postcode: prev.postcode || '',
        is_trained_mediator: Boolean(prev.is_trained_mediator),
        is_trained_center_committee: Boolean(prev.is_trained_center_committee),
        training_batch: prev.training_batch || '',
        certificate_no: prev.certificate_no || '',
        training_organizer: prev.training_organizer || '',
      });
    }
  }

  // 2. ค้นจากตารางผู้ไกล่เกลี่ย (mediator_officers)
  try {
    let mq = admin
      .from('mediator_officers')
      .select('title, first_name, last_name, phone_updated, phone_original, province, district, subdistrict')
      .limit(1);
    if (citizenId.length === 13) {
      mq = mq.eq('id_card_number', citizenId);
    } else {
      mq = mq.eq('first_name', firstName).eq('last_name', lastName);
    }
    const { data: mo, error: moErr } = await mq.maybeSingle();
    if (!moErr && mo) {
      return NextResponse.json({
        found: true,
        source: 'mediator_officers',
        title: mo.title || '',
        first_name: mo.first_name || '',
        last_name: mo.last_name || '',
        phone: mo.phone_updated || mo.phone_original || '',
        province: mo.province || '',
        district: mo.district || '',
        subdistrict: mo.subdistrict || '',
        is_trained_mediator: true,
        training_organizer: 'กรมคุ้มครองสิทธิและเสรีภาพ',
      });
    }
  } catch {
    // ข้ามหากไม่มีตาราง
  }

  return NextResponse.json({ found: false });
}
