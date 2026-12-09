import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isTrainingEnv } from '@/utils/env';
import thaiGeoDopa from '@/data/thaiGeoDopa.json';

type DopaTree = Record<string, Record<string, Record<string, [string, string]>>>;
const DOPA = thaiGeoDopa as unknown as DopaTree;

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const province = (searchParams.get('province') || '').trim();
    if (!province) {
      return NextResponse.json({ rows: [], provinceAbbr: '' });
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

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    let existingCenters: { district: string; subdistrict: string; center_code: string | null; province_abbr: string | null }[] = [];
    let provinceAbbr = '';

    const localToken = process.env.NODE_ENV === 'development' && isTrainingEnv()
      ? req.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1]
      : undefined;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const apiKey = key || (localToken ? anonKey : undefined);

    if (url && apiKey) {
      const client = createClient(url, apiKey, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: !key && localToken ? { headers: { Authorization: `Bearer ${localToken}` } } : undefined,
      });
      const { data } = await client
        .from('mediation_centers')
        .select('district, subdistrict, center_code, province_abbr')
        .eq('province', province)
        .limit(1500);
      existingCenters = data || [];
      provinceAbbr = existingCenters.find((c) => c.province_abbr)?.province_abbr || '';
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
