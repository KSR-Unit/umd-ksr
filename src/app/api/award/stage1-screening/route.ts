import { NextResponse } from 'next/server';
import { requireAwardManager } from '@/lib/serverAuthGuard';
import { resolveAwardCriteria } from '@/config/awardCriteria';
import type { StaffScreeningEntry } from '@/types/awardStage1';

/**
 * บันทึกผลการกลั่นกรองเบื้องต้นโดยเจ้าหน้าที่ส่วนกลาง / กลุ่มงานพัฒนาและส่งเสริมระบบมาตรฐานฯ
 * แยกออกจากคะแนนประเมินตนเองของศูนย์ และคะแนนมติคณะอนุกรรมการอย่างเด็ดขาด
 */
export async function POST(req: Request) {
  const auth = await requireAwardManager(req);
  if ('response' in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      assessment_id?: string;
      staff_screening?: Record<string, StaffScreeningEntry>;
      staff_screening_summary?: string;
      complete?: boolean;
    };

    const assessmentId = String(body.assessment_id || '').trim();
    if (!assessmentId) {
      return NextResponse.json({ error: 'ไม่พบรหัสใบสมัครที่ต้องการกลั่นกรอง' }, { status: 400 });
    }

    const { data: sa, error: fetchErr } = await auth.admin
      .from('mediation_self_assessments')
      .select('id, year, round_id, status')
      .eq('id', assessmentId)
      .maybeSingle();

    if (fetchErr || !sa) {
      return NextResponse.json({ error: 'ไม่พบใบสมัครศูนย์นี้ในระบบ' }, { status: 404 });
    }

    const { data: roundRow } = sa.round_id
      ? await auth.admin.from('mediation_award_rounds').select('stage1_criteria_config').eq('id', sa.round_id).maybeSingle()
      : await auth.admin.from('mediation_award_rounds').select('stage1_criteria_config').eq('year', sa.year).maybeSingle();

    const sections = resolveAwardCriteria(roundRow?.stage1_criteria_config);
    const allItems = sections.flatMap((s) => s.items);
    const rawMap = body.staff_screening && typeof body.staff_screening === 'object' ? body.staff_screening : {};

    const cleanMap: Record<string, StaffScreeningEntry> = {};
    let totalScore = 0;
    let filledCount = 0;

    for (const item of allItems) {
      const entry = rawMap[item.id];
      const rawScore = entry?.score;
      const hasScore = rawScore !== null && rawScore !== undefined && String(rawScore) !== '';
      const numScore = hasScore ? Number(rawScore) : null;
      const validScore =
        numScore !== null && Number.isFinite(numScore) && numScore >= 0 && numScore <= item.maxScore
          ? Number(numScore.toFixed(2))
          : null;

      if (validScore !== null) {
        totalScore += validScore;
        filledCount += 1;
      }

      const rubrics = Array.isArray(entry?.passed_rubrics)
        ? Array.from(new Set(entry.passed_rubrics.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0)))
        : [];

      cleanMap[item.id] = {
        score: validScore,
        passed_rubrics: rubrics,
        evidence_note: String(entry?.evidence_note || '').trim(),
      };
    }

    const markComplete = Boolean(body.complete);
    if (markComplete && filledCount < allItems.length) {
      return NextResponse.json(
        { error: `กรุณาให้คะแนนกลั่นกรองเบื้องต้นให้ครบทั้ง ${allItems.length} ข้อ (ปัจจุบันกรอกแล้ว ${filledCount}/${allItems.length} ข้อ)` },
        { status: 400 }
      );
    }

    const roundedTotal = Number(totalScore.toFixed(2));
    const nowIso = new Date().toISOString();
    const actorName = auth.profile.name || auth.profile.unit_code || auth.profile.email;

    const { data: updated, error: updErr } = await auth.admin
      .from('mediation_self_assessments')
      .update({
        staff_screening: cleanMap,
        staff_screened_score: filledCount > 0 ? roundedTotal : null,
        staff_screening_status: markComplete ? 'completed' : filledCount > 0 ? 'in_progress' : 'pending',
        staff_screening_summary: String(body.staff_screening_summary || '').trim() || null,
        staff_screened_by: auth.profile.id,
        staff_screened_by_name: actorName,
        staff_screened_at: nowIso,
        updated_at: nowIso,
      })
      .eq('id', assessmentId)
      .select('id, staff_screening, staff_screened_score, staff_screening_status, staff_screening_summary, staff_screened_by_name, staff_screened_at')
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, screening: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกผลกลั่นกรองเบื้องต้นไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
