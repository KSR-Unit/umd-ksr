import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';
import { getRoleBucket } from '@/config/centerStandards';
import { isActiveRegisteredCenter } from '@/lib/centerEligibility';

function buildFullName(c: { title?: string | null; first_name?: string | null; last_name?: string | null }): string {
  const t = String(c.title || '').trim();
  const f = String(c.first_name || '').trim();
  const l = String(c.last_name || '').trim();
  const joined = `${t}${t && !t.endsWith('.') && !/^(นาย|นาง|นางสาว)$/.test(t) ? ' ' : ''}${f}${l ? ` ${l}` : ''}`.trim();
  return joined.replace(/\s+/g, ' ');
}

async function fetchAllPages<T>(makePage: (from: number, to: number) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const first = await Promise.all([makePage(0, 999), makePage(1000, 1999), makePage(2000, 2999), makePage(3000, 3999)]);
  const rows = first.flatMap((r) => r.data || []);
  if ((first[3].data || []).length === 1000) {
    for (let offset = 4000; offset < 20000; offset += 1000) {
      const { data } = await makePage(offset, offset + 999);
      if (!data || data.length === 0) break;
      rows.push(...data);
      if (data.length < 1000) break;
    }
  }
  return rows;
}

export async function GET(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  const url = new URL(req.url);
  const mode = url.searchParams.get('mode') || 'years';

  if (mode === 'years') {
    const rows = await fetchAllPages<{ fiscal_year: string | null }>((from, to) =>
      auth.admin
        .from('mediation_center_assessments')
        .select('fiscal_year')
        .eq('assessment_type', 'annual')
        .not('fiscal_year', 'is', null)
        .ilike('center_code', 'ศกช.%')
        .order('id', { ascending: true })
        .range(from, to)
    );
    const counts = new Map<string, number>();
    for (const r of rows) {
      const y = String(r.fiscal_year || '').trim();
      if (/^\d{4}$/.test(y)) counts.set(y, (counts.get(y) || 0) + 1);
    }
    const years = Array.from(counts.entries())
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => Number(b.year) - Number(a.year));
    return NextResponse.json({ years });
  }

  if (mode === 'postal_candidates') {
    const year = String(url.searchParams.get('year') || '2570').trim();
    const includeAll = url.searchParams.get('include_all') === '1';

    const [{ data: granted }, { data: existingSubs }, allCenters, presidentRows] = await Promise.all([
      auth.admin.from('mediation_center_grades').select('unit_code, grade, score').eq('year', year),
      auth.admin.from('mediation_self_assessments').select('unit_code').eq('year', year),
      fetchAllPages<any>((from, to) =>
        auth.admin
          .from('mediation_centers')
          .select('id, legacy_rowkey, center_code, name, province, district, subdistrict, status, order_no, order_year, termination_order_no')
          .order('id', { ascending: true })
          .range(from, to)
      ),
      fetchAllPages<any>((from, to) =>
        auth.admin
          .from('mediation_center_committees')
          .select('center_id, legacy_center_key, title, first_name, last_name, committee_role, term_status')
          .ilike('committee_role', '%ประธาน%')
          .neq('term_status', 'expired')
          .neq('term_status', 'deleted')
          .order('id', { ascending: true })
          .range(from, to)
      ),
    ]);

    const submittedSet = new Set((existingSubs || []).map((s: any) => String(s.unit_code || '').trim().toUpperCase()));
    const grantedMap = new Map<string, { grade: string; score: number }>();
    for (const g of granted || []) {
      grantedMap.set(String(g.unit_code || '').trim().toUpperCase(), { grade: g.grade || '-', score: Number(g.score) || 0 });
    }

    const presByCenterId = new Map<string, string>();
    const presByLegacyKey = new Map<string, string>();
    for (const p of presidentRows) {
      if (getRoleBucket(p.committee_role) !== 'president') continue;
      const fullName = buildFullName(p);
      if (!fullName) continue;
      if (p.center_id && !presByCenterId.has(p.center_id)) presByCenterId.set(p.center_id, fullName);
      if (p.legacy_center_key && !presByLegacyKey.has(p.legacy_center_key)) presByLegacyKey.set(p.legacy_center_key, fullName);
    }

    const list = allCenters
      .filter((c) => {
        const code = String(c.center_code || '').trim().toUpperCase();
        if (!code || submittedSet.has(code)) return false;
        if (includeAll) return isActiveRegisteredCenter(c);
        return grantedMap.has(code);
      })
      .map((c) => {
        const code = String(c.center_code || '').trim();
        const key = code.toUpperCase();
        const gr = grantedMap.get(key);
        const chairmanName =
          presByCenterId.get(c.id) || (c.legacy_rowkey ? presByLegacyKey.get(c.legacy_rowkey) : '') || '';
        return {
          center_code: code,
          name: c.name || code,
          province: c.province || '',
          district: c.district || '',
          subdistrict: c.subdistrict || '',
          is_approved: Boolean(gr),
          grade: gr?.grade || null,
          score: gr?.score ?? null,
          chairman_name: chairmanName,
        };
      })
      .sort((a, b) => Number(b.is_approved) - Number(a.is_approved) || a.center_code.localeCompare(b.center_code));

    return NextResponse.json({
      approved_total: grantedMap.size,
      submitted_count: submittedSet.size,
      candidates: list,
    });
  }

  return NextResponse.json({ error: 'โหมดไม่ถูกต้อง' }, { status: 400 });
}
