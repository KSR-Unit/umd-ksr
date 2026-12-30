import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { verifyAssessorSessionCookie } from '@/lib/assessorAuth';
import { resolveAwardCriteria, resolveAwardEligibility } from '@/config/awardCriteria';
import { resolveAwardTiers, resolveStage2Criteria } from '@/config/awardStage2Criteria';

/** คืนเฉพาะศูนย์ที่คณะอนุกรรมการท่านนี้ได้รับมอบหมาย + ผลตรวจของตนเองเท่านั้น (ไม่เปิดเผยคะแนนอนุกรรมการท่านอื่น) */
export async function GET(req: Request) {
  const session = verifyAssessorSessionCookie(req);
  if (!session) {
    return NextResponse.json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }, { status: 401 });
  }

  const admin = getSupabaseAdmin();
  const [{ data: assessor }, { data: roundRow }, { data: assigns }, { data: myReviews }] = await Promise.all([
    admin
      .from('mediation_award_assessors')
      .select('id, full_name, organization, round_year, status, expires_at')
      .eq('id', session.assessorId)
      .maybeSingle(),
    admin
      .from('mediation_award_rounds')
      .select('year, eligibility_config, stage1_criteria_config, stage2_criteria_config, award_tiers_config')
      .eq('year', session.roundYear)
      .maybeSingle(),
    admin
      .from('mediation_award_assignments')
      .select('id, assessment_id, stage, visit_mode, visit_date, status, updated_at')
      .eq('assessor_id', session.assessorId)
      .eq('round_year', session.roundYear)
      .order('stage', { ascending: true }),
    admin
      .from('mediation_award_reviews')
      .select('id, assignment_id, stage, conflict_declared, criteria_scores, total_score, strengths, recommendations, evidence_url, status, submitted_at, updated_at')
      .eq('assessor_id', session.assessorId)
      .eq('round_year', session.roundYear),
  ]);

  if (!assessor || assessor.status !== 'active' || new Date(assessor.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: 'สิทธิ์การใช้งานลิงก์นี้ถูกระงับหรือหมดอายุแล้ว' }, { status: 403 });
  }

  const assignList = assigns || [];
  const assessmentIds = Array.from(new Set(assignList.map((a) => a.assessment_id)));
  const subMap = new Map<string, any>();

  if (assessmentIds.length > 0) {
    const { data: subs } = await admin
      .from('mediation_self_assessments')
      .select(
        'id, unit_code, year, total_score, criteria, submission_channel, postal_tracking_no, postal_received_date, postal_attachment_url, previously_awarded, previous_award_year, continuation_note, certified_by_name, stage1_avg_score, staff_screening, staff_screened_score, staff_screening_status, staff_screening_summary, staff_screened_by_name, staff_screened_at'
      )
      .in('id', assessmentIds);

    const codes = Array.from(new Set((subs || []).map((s) => s.unit_code).filter(Boolean)));
    const { data: centers } = await admin
      .from('mediation_centers')
      .select('center_code, name, subdistrict, district, province')
      .in('center_code', codes.length > 0 ? codes : ['__none__']);
    const cMap = new Map((centers || []).map((c) => [String(c.center_code || '').trim().toUpperCase(), c]));

    for (const s of subs || []) {
      const c = cMap.get(String(s.unit_code || '').trim().toUpperCase());
      subMap.set(s.id, {
        ...s,
        center_name: c?.name || s.unit_code,
        subdistrict: c?.subdistrict || '',
        district: c?.district || '',
        province: c?.province || '',
      });
    }
  }

  const revMap = new Map((myReviews || []).map((r) => [r.assignment_id, r]));
  const items = assignList
    .map((a) => ({
      ...a,
      submission: subMap.get(a.assessment_id) || null,
      my_review: revMap.get(a.id) || null,
    }))
    .filter((x) => Boolean(x.submission));

  return NextResponse.json({
    assessor: {
      id: assessor.id,
      full_name: assessor.full_name,
      organization: assessor.organization,
      round_year: assessor.round_year,
    },
    roundConfig: {
      year: session.roundYear,
      eligibility: resolveAwardEligibility(roundRow?.eligibility_config, session.roundYear),
      stage1Criteria: resolveAwardCriteria(roundRow?.stage1_criteria_config),
      stage2Criteria: resolveStage2Criteria(roundRow?.stage2_criteria_config),
      awardTiers: resolveAwardTiers(roundRow?.award_tiers_config),
    },
    assignments: items,
  });
}
