import { NextRequest, NextResponse } from 'next/server';
import {
  canAccessProvince,
  requireAuthenticatedUser,
  sanitizePostgrestTerm,
} from '@/lib/serverAuthGuard';
import { isRealOrderNo, isTerminatedCenterRecord } from '@/config/centerStandards';
import { normalizeProvince } from '@/utils/formatters';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedUser(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    if (profile.role !== 'admin' && profile.role !== 'subadmin') {
      return NextResponse.json({ error: 'อนุญาตเฉพาะเจ้าหน้าที่เท่านั้น' }, { status: 403 });
    }

    const sp = req.nextUrl.searchParams;
    const centerId = sp.get('centerId')?.trim();

    if (centerId) {
      const { data: center } = await admin
        .from('mediation_centers')
        .select('id, center_code, name, province, district, subdistrict, legacy_rowkey, status, termination_order_no')
        .eq('id', centerId)
        .maybeSingle();

      if (!center) {
        return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์' }, { status: 404 });
      }
      if (!canAccessProvince(profile, center.province)) {
        return NextResponse.json({ error: 'ไม่มีสิทธิ์เข้าถึงศูนย์นอกจังหวัดที่รับผิดชอบ' }, { status: 403 });
      }
      if (isTerminatedCenterRecord(center)) {
        return NextResponse.json({ error: 'ศูนย์นี้ยุติการดำเนินการแล้ว' }, { status: 400 });
      }

      const rowkey = sanitizePostgrestTerm(center.legacy_rowkey) || '__none__';
      const { data: rawMembers, error: mErr } = await admin
        .from('mediation_center_committees')
        .select('id, title, first_name, last_name, committee_role, phone, photo_url, citizen_id, auth_user_id, term_status')
        .or(`center_id.eq.${center.id},legacy_center_key.eq.${rowkey}`)
        .neq('term_status', 'deleted')
        .order('first_name', { ascending: true });
      if (mErr) throw mErr;

      const activeMembers = (rawMembers || []).filter(
        (m) =>
          m.term_status !== 'expired' &&
          !String(m.term_status || '').includes('หมดวาระ') &&
          !String(m.committee_role || '').includes('หมดวาระ') &&
          String(m.first_name || '').trim() !== '-'
      );

      const authIds = Array.from(new Set(activeMembers.map((m) => m.auth_user_id).filter(Boolean) as string[]));
      const personalAuthSet = new Set<string>();
      if (authIds.length > 0) {
        const { data: profs } = await admin
          .from('app_user_profiles')
          .select('id, unit_code, status')
          .in('id', authIds);
        for (const p of profs || []) {
          if (String(p.unit_code || '').startsWith('CM-') && p.status !== 'ปิด') {
            personalAuthSet.add(p.id);
          }
        }
      }

      return NextResponse.json({
        center: {
          id: center.id,
          center_code: center.center_code,
          name: center.name,
          province: center.province,
          district: center.district,
          subdistrict: center.subdistrict,
        },
        members: activeMembers.map((m) => ({
          id: m.id,
          title: m.title,
          first_name: m.first_name,
          last_name: m.last_name,
          committee_role: m.committee_role,
          phone: m.phone,
          photo_url: m.photo_url,
          hasCitizenId: Boolean(m.citizen_id && m.citizen_id.replace(/\D/g, '').length === 13),
          hasPersonalAccount: Boolean(m.auth_user_id && personalAuthSet.has(m.auth_user_id)),
          term_status: m.term_status,
        })),
      });
    }

    const q = sanitizePostgrestTerm(sp.get('q'));
    const requestedProv = sp.get('province')?.trim() || '';
    const effectiveProv = profile.role === 'subadmin' ? profile.province || '' : requestedProv;

    let query = admin
      .from('mediation_centers')
      .select('id, center_code, name, province, district, subdistrict, phone, order_no, termination_order_no, status')
      .neq('status', 'ยุติ')
      .order('province', { ascending: true })
      .order('center_code', { ascending: true })
      .limit(300);

    if (effectiveProv) {
      const cleanProv = effectiveProv.replace(/^(จังหวัด|จ\.)\s*/u, '').trim();
      query = query.ilike('province', `%${sanitizePostgrestTerm(cleanProv)}%`);
    }
    if (q) {
      query = query.or(`name.ilike.%${q}%,center_code.ilike.%${q}%,district.ilike.%${q}%,subdistrict.ilike.%${q}%`);
    }

    const { data: rows, error } = await query;
    if (error) throw error;

    const myNormProv = normalizeProvince(effectiveProv);
    const activeCenters = (rows || [])
      .filter((c) => {
        if (!isRealOrderNo(c.order_no) || isTerminatedCenterRecord(c)) return false;
        if (effectiveProv && normalizeProvince(c.province) !== myNormProv) return false;
        return true;
      })
      .slice(0, 60)
      .map((c) => ({
        id: c.id,
        center_code: c.center_code,
        name: c.name,
        province: c.province,
        district: c.district,
        subdistrict: c.subdistrict,
        phone: c.phone,
      }));

    return NextResponse.json({ centers: activeCenters });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'โหลดรายชื่อศูนย์ไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
