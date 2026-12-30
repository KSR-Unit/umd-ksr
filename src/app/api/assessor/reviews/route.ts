import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { recalculateAssessmentAwardScores, verifyAssessorSessionCookie } from '@/lib/assessorAuth';

export async function POST(req: Request) {
  const session = verifyAssessorSessionCookie(req);
  if (!session) {
    return NextResponse.json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      assignment_id?: string;
      conflict_declared?: boolean;
      criteria_scores?: Record<string, { score: number | null; comment?: string; stance?: 'agree_staff' | 'disagree' }>;
      strengths?: string;
      recommendations?: string;
      evidence_url?: string;
      submit_final?: boolean;
    };

    const assignmentId = String(body.assignment_id || '').trim();
    if (!assignmentId) {
      return NextResponse.json({ error: 'ไม่พบรหัสรายการตรวจประเมิน' }, { status: 400 });
    }

    const admin = getSupabaseAdmin();
    const [{ data: assessor }, { data: assign }] = await Promise.all([
      admin
        .from('mediation_award_assessors')
        .select('id, status, expires_at')
        .eq('id', session.assessorId)
        .maybeSingle(),
      admin
        .from('mediation_award_assignments')
        .select('id, round_year, assessment_id, assessor_id, stage, status')
        .eq('id', assignmentId)
        .eq('assessor_id', session.assessorId)
        .maybeSingle(),
    ]);

    if (!assessor || assessor.status !== 'active' || new Date(assessor.expires_at).getTime() < Date.now()) {
      return NextResponse.json({ error: 'ลิงก์ของท่านถูกระงับหรือหมดอายุแล้ว' }, { status: 403 });
    }
    if (!assign) {
      return NextResponse.json({ error: 'ท่านไม่มีสิทธิ์ตรวจประเมินศูนย์นี้' }, { status: 403 });
    }
    if (assign.status === 'submitted') {
      return NextResponse.json({ error: 'ส่งผลคะแนนศูนย์นี้เรียบร้อยแล้ว (หากต้องการแก้ไข กรุณาแจ้งเจ้าหน้าที่ปลดล็อก)' }, { status: 400 });
    }

    const submitFinal = Boolean(body.submit_final);
    const conflictDeclared = Boolean(body.conflict_declared);
    if (submitFinal && !conflictDeclared) {
      return NextResponse.json({ error: 'กรุณากดยืนยันคำรับรองว่าไม่มีส่วนได้เสียกับศูนย์นี้ก่อนส่งผลคะแนน' }, { status: 400 });
    }

    const scoresObj = body.criteria_scores && typeof body.criteria_scores === 'object' ? body.criteria_scores : {};
    const totalScore = Number(
      Object.values(scoresObj)
        .reduce((sum, entry) => {
          const n = Number(entry?.score);
          return sum + (!Number.isNaN(n) && entry?.score !== null && entry?.score !== undefined ? n : 0);
        }, 0)
        .toFixed(2)
    );

    const nowIso = new Date().toISOString();
    const { data: review, error: revErr } = await admin
      .from('mediation_award_reviews')
      .upsert(
        {
          assignment_id: assign.id,
          round_year: assign.round_year,
          assessment_id: assign.assessment_id,
          assessor_id: session.assessorId,
          stage: assign.stage,
          conflict_declared: conflictDeclared,
          criteria_scores: scoresObj,
          total_score: totalScore,
          strengths: String(body.strengths || '').trim() || null,
          recommendations: String(body.recommendations || '').trim() || null,
          evidence_url: String(body.evidence_url || '').trim() || null,
          status: submitFinal ? 'submitted' : 'draft',
          submitted_at: submitFinal ? nowIso : null,
          updated_at: nowIso,
        },
        { onConflict: 'assignment_id' }
      )
      .select('*')
      .single();

    if (revErr) return NextResponse.json({ error: revErr.message }, { status: 500 });

    const { error: assignErr } = await admin
      .from('mediation_award_assignments')
      .update({
        status: submitFinal ? 'submitted' : 'in_progress',
        updated_at: nowIso,
      })
      .eq('id', assign.id);

    if (assignErr) return NextResponse.json({ error: assignErr.message }, { status: 500 });

    if (submitFinal) {
      await recalculateAssessmentAwardScores(admin, assign.assessment_id);
    }

    return NextResponse.json({ ok: true, review });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'บันทึกผลคะแนนไม่สำเร็จ' }, { status: 500 });
  }
}
