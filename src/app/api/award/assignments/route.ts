import { NextResponse } from 'next/server';
import { requireAwardManager } from '@/lib/serverAuthGuard';
import { recalculateAssessmentAwardScores } from '@/lib/assessorAuth';

export async function GET(req: Request) {
  const auth = await requireAwardManager(req);
  if ('response' in auth) return auth.response;

  const { searchParams } = new URL(req.url);
  const year = (searchParams.get('year') || '2570').trim();

  const [subsRes, assignRes, revRes, assRes] = await Promise.all([
    auth.admin
      .from('mediation_self_assessments')
      .select('id, user_id, center_id, unit_code, year, status, total_score, submission_channel, postal_tracking_no, postal_received_date, postal_attachment_url, consents, previously_awarded, previous_award_year, continuation_note, certified_by_name, staff_screening_status, staff_screened_score, stage1_resolution_status, stage1_meeting_no, stage1_meeting_date, stage1_avg_score, stage1_passed, stage2_avg_score, final_award_tier, public_disclosure_approved, complaint_note, updated_at')
      .eq('year', year)
      .order('updated_at', { ascending: false }),
    auth.admin
      .from('mediation_award_assignments')
      .select('id, round_year, assessment_id, assessor_id, stage, visit_mode, visit_date, status, updated_at')
      .eq('round_year', year),
    auth.admin
      .from('mediation_award_reviews')
      .select('id, assignment_id, assessment_id, assessor_id, stage, conflict_declared, criteria_scores, total_score, strengths, recommendations, evidence_url, status, submitted_at, updated_at')
      .eq('round_year', year),
    auth.admin
      .from('mediation_award_assessors')
      .select('id, full_name, organization, status')
      .eq('round_year', year),
  ]);

  if (subsRes.error) return NextResponse.json({ error: subsRes.error.message }, { status: 500 });

  const subs = subsRes.data || [];
  const centerIds = Array.from(new Set(subs.map((s) => s.center_id).filter(Boolean)));
  const unitCodes = Array.from(new Set(subs.map((s) => s.unit_code).filter(Boolean)));
  const centerMap = new Map<string, { name: string; subdistrict: string; district: string; province: string }>();

  if (centerIds.length > 0 || unitCodes.length > 0) {
    const { data: centers } = await auth.admin
      .from('mediation_centers')
      .select('id, center_code, name, subdistrict, district, province')
      .in('center_code', unitCodes.length > 0 ? unitCodes : ['__none__']);
    for (const c of centers || []) {
      centerMap.set(String(c.center_code || '').trim().toUpperCase(), {
        name: c.name || c.center_code,
        subdistrict: c.subdistrict || '',
        district: c.district || '',
        province: c.province || '',
      });
    }
  }

  const enrichedSubs = subs.map((s) => {
    const meta = centerMap.get(String(s.unit_code || '').trim().toUpperCase());
    return {
      ...s,
      center_name: meta?.name || s.unit_code,
      subdistrict: meta?.subdistrict || '',
      district: meta?.district || '',
      province: meta?.province || '',
    };
  });

  return NextResponse.json({
    submissions: enrichedSubs,
    assignments: assignRes.data || [],
    reviews: revRes.data || [],
    assessors: assRes.data || [],
  });
}

export async function POST(req: Request) {
  const auth = await requireAwardManager(req);
  if ('response' in auth) return auth.response;

  try {
    const body = (await req.json()) as Record<string, any>;
    const action = String(body.action || 'assign');

    if (action === 'assign') {
      const roundYear = String(body.round_year || '').trim();
      const stage = body.stage === 'stage2_site_visit' ? 'stage2_site_visit' : 'stage1_doc';
      const assessmentIds = Array.isArray(body.assessment_ids) ? body.assessment_ids.map(String) : [];
      const assessorIds = Array.isArray(body.assessor_ids) ? body.assessor_ids.map(String) : [];
      if (!roundYear || assessmentIds.length === 0 || assessorIds.length === 0) {
        return NextResponse.json({ error: 'กรุณาเลือกศูนย์และคณะอนุกรรมการอย่างน้อย 1 รายการ' }, { status: 400 });
      }
      const visitMode = stage === 'stage2_site_visit' && (body.visit_mode === 'onsite' || body.visit_mode === 'online') ? body.visit_mode : null;
      const visitDate = stage === 'stage2_site_visit' && body.visit_date ? String(body.visit_date).slice(0, 10) : null;

      const rows = [];
      for (const assessment_id of assessmentIds) {
        for (const assessor_id of assessorIds) {
          rows.push({
            round_year: roundYear,
            assessment_id,
            assessor_id,
            stage,
            visit_mode: visitMode,
            visit_date: visitDate,
            assigned_by: auth.user.id,
            updated_at: new Date().toISOString(),
          });
        }
      }

      const { error } = await auth.admin
        .from('mediation_award_assignments')
        .upsert(rows, { onConflict: 'assessment_id,assessor_id,stage' });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, count: rows.length });
    }

    if (action === 'unassign') {
      const assignmentId = String(body.assignment_id || '').trim();
      if (!assignmentId) return NextResponse.json({ error: 'ไม่พบรหัสรายการมอบหมาย' }, { status: 400 });
      const { data: row } = await auth.admin
        .from('mediation_award_assignments')
        .select('id, assessment_id, status')
        .eq('id', assignmentId)
        .maybeSingle();
      if (!row) return NextResponse.json({ error: 'ไม่พบรายการมอบหมาย' }, { status: 404 });
      if (row.status === 'submitted') {
        return NextResponse.json({ error: 'อนุกรรมการส่งคะแนนแล้ว กรุณาปลดล็อกเป็นฉบับร่างก่อนยกเลิกมอบหมาย' }, { status: 400 });
      }
      const { error } = await auth.admin.from('mediation_award_assignments').delete().eq('id', assignmentId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    if (action === 'reopen_review') {
      const assignmentId = String(body.assignment_id || '').trim();
      const { data: assign } = await auth.admin
        .from('mediation_award_assignments')
        .select('id, assessment_id')
        .eq('id', assignmentId)
        .maybeSingle();
      if (!assign) return NextResponse.json({ error: 'ไม่พบรายการมอบหมาย' }, { status: 404 });

      await Promise.all([
        auth.admin.from('mediation_award_reviews').update({ status: 'draft', updated_at: new Date().toISOString() }).eq('assignment_id', assignmentId),
        auth.admin.from('mediation_award_assignments').update({ status: 'in_progress', updated_at: new Date().toISOString() }).eq('id', assignmentId),
      ]);
      await recalculateAssessmentAwardScores(auth.admin, assign.assessment_id);
      return NextResponse.json({ ok: true });
    }

    if (action === 'update_disclosure') {
      const assessmentId = String(body.assessment_id || '').trim();
      if (!assessmentId) return NextResponse.json({ error: 'ไม่พบรหัสใบสมัคร' }, { status: 400 });
      const { error } = await auth.admin
        .from('mediation_self_assessments')
        .update({
          public_disclosure_approved: Boolean(body.public_disclosure_approved),
          complaint_note: String(body.complaint_note || '').trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', assessmentId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'ไม่รองรับคำสั่งที่ระบุ' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}
