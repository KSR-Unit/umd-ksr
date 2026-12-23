import { NextResponse } from 'next/server';
import { PROVINCE_ABBR_MAP } from '@/config/provinces';
import { isRegistryManagerProfile, requireAuthenticatedUser } from '@/lib/serverAuthGuard';
import thaiGeoDopa from '@/data/thaiGeoDopa.json';

type DopaTree = Record<string, Record<string, Record<string, [string, string]>>>;
const DOPA = thaiGeoDopa as unknown as DopaTree;

export async function GET(req: Request) {
  try {
    const auth = await requireAuthenticatedUser(req);
    if ('response' in auth) return auth.response;

    const { searchParams } = new URL(req.url);
    const province = (searchParams.get('province') || '').trim();
    if (!province) {
      return NextResponse.json({ rows: [], existingCenters: [], provinceAbbr: '' });
    }

    const dopaProv = DOPA[province] || {};
    const rows: {
      district: string;
      subdistrict: string;
      postcode: string;
      dopaCode4: string;
    }[] = [];

    for (const [dist, subs] of Object.entries(dopaProv)) {
      for (const [sub, [code4, zip]] of Object.entries(subs)) {
        rows.push({ district: dist, subdistrict: sub, postcode: zip, dopaCode4: code4 });
      }
    }

    let existingCenters: { district: string; subdistrict: string; center_code: string | null; province_abbr: string | null }[] = [];
    let provinceAbbr = PROVINCE_ABBR_MAP[province] || '';

    if (isRegistryManagerProfile(auth.profile)) {
      const { data } = await auth.admin
        .from('mediation_centers')
        .select('district, subdistrict, center_code, province_abbr')
        .eq('province', province)
        .limit(1500);
      existingCenters = data || [];
      if (!provinceAbbr) {
        provinceAbbr = existingCenters.find((c) => c.province_abbr)?.province_abbr || '';
      }
      if (!provinceAbbr) {
        const m = existingCenters.find((c) => c.center_code)?.center_code?.match(/^ศกช\.(\S+)/);
        if (m) provinceAbbr = m[1];
      }
    }

    return NextResponse.json({ rows, existingCenters, provinceAbbr });
  } catch {
    return NextResponse.json({ rows: [], existingCenters: [], provinceAbbr: '' });
  }
}
