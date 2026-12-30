import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/serverAuthGuard';
import { isTrainingEnv } from '@/utils/env';

const DEMO_UNIT_CODE = 'ศกช.กท 000000';

/**
 * ส่งออกรายงานติดตามการส่งรายงานประจำเดือนระดับ "ศูนย์จริง" (อ้างอิงจาก mediation_centers)
 * ใช้ center_code (เช่น ศกช.กท 360401) และชื่อศูนย์จริง ไม่ใช้รหัส U-xxxx หรือชื่อบุคคล
 */
export async function GET(req: Request) {
  try {
    const auth = await requireAuthenticatedUser(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    if (profile.role !== 'admin' && profile.role !== 'subadmin') {
      return NextResponse.json({ error: 'สงวนสิทธิ์เฉพาะเจ้าหน้าที่เท่านั้น' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const month = parseInt(searchParams.get('month') || '', 10);
    const yearBE = parseInt(searchParams.get('year') || '', 10);
    // บังคับขอบเขตจังหวัดฝั่งเซิร์ฟเวอร์สำหรับเจ้าหน้าที่จังหวัด (ห้ามส่งออกจังหวัดอื่น)
    const provinceFilter =
      profile.role === 'subadmin'
        ? String(profile.province || '').trim()
        : (searchParams.get('province') || '').trim();
    const districtFilter = (searchParams.get('district') || '').trim();
    const statusFilter = (searchParams.get('status') || 'all').trim();

    if (profile.role === 'subadmin' && !provinceFilter) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลจังหวัดที่รับผิดชอบในบัญชีผู้ใช้' }, { status: 403 });
    }

    if (!month || !yearBE || month < 1 || month > 12) {
      return NextResponse.json({ rows: [] });
    }

    const yearCE = yearBE - 543;
    const startDt = `${yearCE}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(yearCE, month, 0).getDate();
    const endDt = `${yearCE}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const fetchAll = async (build: (from: number, to: number) => any) => {
      const all: any[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await build(from, from + 999);
        if (error || !data || data.length === 0) break;
        all.push(...data);
        if (data.length < 1000) break;
      }
      return all;
    };

    const [centers, profiles, meetings, activities, trainings, ems, otherLaws, zeros] = await Promise.all([
      fetchAll((f, t) => {
        let q = admin
          .from('mediation_centers')
          .select('id, center_code, name, province, district, subdistrict, phone, termination_order_no')
          .order('province', { ascending: true })
          .order('center_code', { ascending: true })
          .range(f, t);
        if (provinceFilter) q = q.eq('province', provinceFilter);
        if (districtFilter) q = q.eq('district', districtFilter);
        return q;
      }),
      fetchAll((f, t) =>
        admin
          .from('app_user_profiles')
          .select('id, unit_code, center_code, name')
          .eq('role', 'user')
          .range(f, t)
      ),
      fetchAll((f, t) =>
        admin.from('mediation_meetings').select('user_id, unit_code').eq('status', 'Active').gte('meeting_date', startDt).lte('meeting_date', endDt).range(f, t)
      ),
      fetchAll((f, t) =>
        admin.from('mediation_activities').select('user_id, unit_code').eq('status', 'Active').gte('activity_date', startDt).lte('activity_date', endDt).range(f, t)
      ),
      fetchAll((f, t) =>
        admin.from('mediation_trainings').select('user_id, unit_code').eq('status', 'Active').gte('training_date', startDt).lte('training_date', endDt).range(f, t)
      ),
      fetchAll((f, t) =>
        admin.from('dispute_ems_reports').select('user_id, unit_code, case_final').eq('status', 'Active').gte('end_date_mediation', startDt).lte('end_date_mediation', endDt).range(f, t)
      ),
      fetchAll((f, t) =>
        admin.from('dispute_other_laws').select('user_id, unit_code').eq('status', 'Active').gte('report_date', startDt).lte('report_date', endDt).range(f, t)
      ),
      fetchAll((f, t) =>
        admin.from('mediation_zero_reports').select('user_id, unit_code').eq('status', 'Active').eq('month', month).eq('year', yearBE).range(f, t)
      ),
    ]);

    const userToCode = new Map<string, string>();
    for (const p of profiles) {
      const code = p.center_code || (p.unit_code && !String(p.unit_code).startsWith('U-') ? p.unit_code : '') || '';
      if (code) {
        userToCode.set(p.id, code);
      } else if (p.name && String(p.name).includes('ศกช.')) {
        userToCode.set(p.id, String(p.name).trim());
      }
    }

    const resolveCode = (row: any) => {
      if (row.unit_code && String(row.unit_code).includes('ศกช.')) return String(row.unit_code).trim();
      return userToCode.get(row.user_id) || row.unit_code || '';
    };

    const statsMap = new Map<string, { total: number; success: number; fail: number; hasZero: boolean }>();
    const bump = (code: string, field: 'total' | 'success' | 'fail' | 'hasZero') => {
      if (!code) return;
      if (!statsMap.has(code)) statsMap.set(code, { total: 0, success: 0, fail: 0, hasZero: false });
      const st = statsMap.get(code)!;
      if (field === 'hasZero') st.hasZero = true;
      else st[field] += 1;
    };

    for (const r of [...meetings, ...activities, ...trainings, ...otherLaws]) bump(resolveCode(r), 'total');
    for (const r of ems) {
      const code = resolveCode(r);
      bump(code, 'total');
      const resText = String(r.case_final || '').trim();
      if (resText === 'ตกลงกันได้') bump(code, 'success');
      else if (resText === 'ตกลงกันไม่ได้') bump(code, 'fail');
    }
    for (const r of zeros) bump(resolveCode(r), 'hasZero');

    const isTrain = isTrainingEnv();
    const out = [];
    for (const c of centers) {
      if (c.termination_order_no && String(c.termination_order_no).trim() !== '') continue;
      if (isTrain && c.center_code === DEMO_UNIT_CODE) continue;

      const st = statsMap.get(c.center_code) || { total: 0, success: 0, fail: 0, hasZero: false };
      const status = st.total > 0 ? 'green' : st.hasZero ? 'yellow' : 'red';
      if (statusFilter !== 'all' && status !== statusFilter) continue;

      out.push({
        center_code: c.center_code,
        name: c.name,
        province: c.province || '-',
        district: c.district || '-',
        subdistrict: c.subdistrict || '-',
        phone: c.phone || '-',
        statusLabel: status === 'green' ? 'ส่งรายงานแล้ว' : status === 'yellow' ? 'ไม่มีผลงาน' : 'ยังไม่รายงาน',
        reportCount: st.total,
        successCount: st.success,
        failCount: st.fail,
      });
    }

    return NextResponse.json({ rows: out }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'ส่งออกข้อมูลติดตามไม่สำเร็จ' }, { status: 500 });
  }
}
