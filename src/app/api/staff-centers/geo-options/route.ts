import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_VENUES = [
  'ที่ทำการผู้ใหญ่บ้าน / กำนัน',
  'ศาลาประชาคม / ที่ทำการชุมชน',
  'องค์กรปกครองส่วนท้องถิ่น (อบต./เทศบาล)',
  'สถานีตำรวจ',
  'บ้านพัก / ที่อยู่อาศัย',
  'อาคารพาณิชย์ / สำนักงานเอกชน',
  'วัด / ศาสนสถาน',
  'สถานศึกษา',
  'สถานที่ราชการอื่น',
];

export async function GET(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      return NextResponse.json({ venues: DEFAULT_VENUES, rows: [] });
    }

    const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const { searchParams } = new URL(req.url);
    const province = (searchParams.get('province') || '').trim();

    if (!province) {
      const { data: vRows } = await admin
        .from('mediation_centers')
        .select('venue_type, organization_type')
        .limit(1000);

      const venueSet = new Set<string>(DEFAULT_VENUES);
      for (const r of vRows || []) {
        if (r.venue_type && r.venue_type.trim()) venueSet.add(r.venue_type.trim());
        if (r.organization_type && r.organization_type.trim()) venueSet.add(r.organization_type.trim());
      }
      return NextResponse.json({ venues: [...venueSet] });
    }

    const { data: geoRows } = await admin
      .from('mediation_centers')
      .select('district, subdistrict, postcode, center_code, province_abbr')
      .eq('province', province)
      .limit(1500);

    return NextResponse.json({ rows: geoRows || [] });
  } catch {
    return NextResponse.json({ venues: DEFAULT_VENUES, rows: [] });
  }
}
