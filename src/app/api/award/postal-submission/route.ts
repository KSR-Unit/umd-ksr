import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';

/**
 * บันทึกใบสมัคร อกตบ. แทนศูนย์ (กรณีศูนย์ส่งเป็นรูปเล่มทางไปรษณีย์ หรือยื่นด้วยตนเองตามข้อ 3.2/3.3)
 * เพื่อให้เข้าสู่คิวตรวจของคณะอนุกรรมการในระบบเดียวกันได้ครบ 100%
 */
export async function POST(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  try {
    const body = (await req.json()) as Record<string, any>;
    const unitCode = String(body.unit_code || '').trim();
    const year = String(body.year || '2570').trim();
    const channel = body.submission_channel === 'walkin' ? 'walkin' : 'postal';
    const certifiedBy = String(body.certified_by_name || '').trim();

    if (!unitCode || !year) {
      return NextResponse.json({ error: 'กรุณาระบุรหัสศูนย์และปีประกวด' }, { status: 400 });
    }
    if (!certifiedBy) {
      return NextResponse.json({ error: 'กรุณาระบุชื่อประธานคณะทำงานผู้ลงนามในเอกสาร (ข้อ 2.1)' }, { status: 400 });
    }

    const [{ data: center }, { data: roundRow }, { data: centerProfile }] = await Promise.all([
      auth.admin
        .from('mediation_centers')
        .select('id, center_code, name')
        .ilike('center_code', unitCode)
        .maybeSingle(),
      auth.admin
        .from('mediation_award_rounds')
        .select('id')
        .eq('year', year)
        .maybeSingle(),
      auth.admin
        .from('app_user_profiles')
        .select('id')
        .or(`center_code.ilike.${unitCode},unit_code.ilike.${unitCode}`)
        .limit(1)
        .maybeSingle(),
    ]);

    if (!center) {
      return NextResponse.json({ error: `ไม่พบรหัสศูนย์ "${unitCode}" ในทะเบียนศูนย์กลาง` }, { status: 404 });
    }

    const totalScore = Math.max(0, Math.min(100, Number(body.total_score) || 0));
    const nowIso = new Date().toISOString();
    const previouslyAwarded = Boolean(body.previously_awarded);

    const { data, error } = await auth.admin
      .from('mediation_self_assessments')
      .upsert(
        {
          user_id: centerProfile?.id || auth.user.id,
          center_id: center.id,
          round_id: roundRow?.id || null,
          unit_code: center.center_code,
          year,
          total_score: totalScore,
          status: 'Submitted',
          submission_channel: channel,
          postal_tracking_no: String(body.postal_tracking_no || '').trim() || null,
          postal_received_date: body.postal_received_date ? String(body.postal_received_date).slice(0, 10) : null,
          postal_attachment_url: String(body.postal_attachment_url || '').trim() || null,
          criteria: (body.criteria && typeof body.criteria === 'object') ? body.criteria : {},
          consents: {
            president_certified: true,
            public_disclosure: true,
            site_visit_consent: true,
            learning_center_ready: true,
          },
          previously_awarded: previouslyAwarded,
          previous_award_year: previouslyAwarded ? String(body.previous_award_year || '').trim() || null : null,
          continuation_note: previouslyAwarded ? String(body.continuation_note || '').trim() || null : null,
          certified_by_name: certifiedBy,
          certified_at: nowIso,
          submitted_by: auth.user.id,
          updated_at: nowIso,
        },
        { onConflict: 'unit_code,year' }
      )
      .select('id, unit_code, year, status, submission_channel')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, submission: data });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}
