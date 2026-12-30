import { NextResponse } from 'next/server';
import { requireAwardManager } from '@/lib/serverAuthGuard';
import { resolveAwardCriteria, resolveAwardEligibility } from '@/config/awardCriteria';
import type { Stage1ResolutionEntry, Stage1ResolutionHistoryItem } from '@/types/awardStage1';

/**
 * GET ?year=2570 — โหลดศูนย์ที่ส่งสมัครแล้วพร้อมผลกลั่นกรองเบื้องต้น, มติขั้นที่ 1 และความเห็นล่วงหน้าของคณะอนุกรรมการ (/assessor)
 * POST — บันทึกฉบับร่างมติ, รับรองมติคะแนนขั้นที่ 1 (ชี้ขาดผ่านเข้า Site Visit), หรือปลดล็อกมติพร้อมเก็บประวัติ
 */
export async function GET(req: Request) {
  const auth = await requireAwardManager(req);
  if ('response' in auth) return auth.response;

  const { searchParams } = new URL(req.url);
  const year = String(searchParams.get('year') || '2570').trim();

  const [{ data: subs, error: subErr }, { data: reviews }, { data: assessors }] = await Promise.all([
    auth.admin
      .from('mediation_self_assessments')
      .select(
        'id, user_id, unit_code, year, status, total_score, submission_channel, postal_tracking_no, postal_attachment_url, certified_by_name, previously_awarded, previous_award_year, criteria, staff_screening, staff_screened_score, staff_screening_status, staff_screening_summary, staff_screened_by_name, staff_screened_at, stage1_resolution, stage1_resolution_status, stage1_meeting_no, stage1_meeting_date, stage1_meeting_note, stage1_resolved_by_name, stage1_resolved_at, stage1_resolution_history, stage1_avg_score, stage1_passed, updated_at'
      )
      .eq('year', year)
      .eq('status', 'Submitted')
      .order('updated_at', { ascending: false }),
    auth.admin
      .from('mediation_award_reviews')
      .select('id, assessment_id, assessor_id, stage, status, total_score, criteria_scores, strengths, recommendations, submitted_at')
      .eq('round_year', year)
      .eq('stage', 'stage1_doc'),
    auth.admin
      .from('mediation_award_assessors')
      .select('id, full_name, organization')
      .eq('round_year', year),
  ]);

  if (subErr) {
    return NextResponse.json({ error: subErr.message }, { status: 500 });
  }

  const subList = subs || [];
  const codes = Array.from(new Set(subList.map((s) => String(s.unit_code || '').trim()).filter(Boolean)));
  const { data: centers } = await auth.admin
    .from('mediation_centers')
    .select('center_code, name, province, district, subdistrict')
    .in('center_code', codes.length > 0 ? codes : ['__none__']);

  const cMap = new Map((centers || []).map((c) => [String(c.center_code || '').trim().toUpperCase(), c]));
  const aMap = new Map((assessors || []).map((a) => [a.id, a]));

  const revBySub = new Map<string, any[]>();
  for (const r of reviews || []) {
    const asr = aMap.get(r.assessor_id);
    const list = revBySub.get(r.assessment_id) || [];
    list.push({
      review_id: r.id,
      assessor_id: r.assessor_id,
      assessor_name: asr?.full_name || 'อนุกรรมการ',
      organization: asr?.organization || null,
      status: r.status,
      total_score: Number(r.total_score) || 0,
      strengths: r.strengths || null,
      recommendations: r.recommendations || null,
      criteria_scores: (r.criteria_scores as Record<string, any>) || {},
      submitted_at: r.submitted_at || null,
    });
    revBySub.set(r.assessment_id, list);
  }

  const records = subList.map((s) => {
    const c = cMap.get(String(s.unit_code || '').trim().toUpperCase());
    return {
      ...s,
      center_name: c?.name || s.unit_code,
      province: c?.province || '',
      district: c?.district || '',
      subdistrict: c?.subdistrict || '',
      staff_screening: (s.staff_screening as Record<string, any>) || {},
      stage1_resolution: (s.stage1_resolution as Record<string, any>) || {},
      stage1_resolution_history: Array.isArray(s.stage1_resolution_history) ? s.stage1_resolution_history : [],
      assessor_reviews: revBySub.get(s.id) || [],
    };
  });

  return NextResponse.json({ records });
}

export async function POST(req: Request) {
  const auth = await requireAwardManager(req);
  if ('response' in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      action?: 'save_draft' | 'resolve' | 'unlock';
      assessment_id?: string;
      stage1_resolution?: Record<string, Stage1ResolutionEntry>;
      stage1_meeting_no?: string;
      stage1_meeting_date?: string;
      stage1_meeting_note?: string;
      reason?: string;
    };

    const action = body.action || 'save_draft';
    const assessmentId = String(body.assessment_id || '').trim();
    if (!assessmentId) {
      return NextResponse.json({ error: 'ไม่พบรหัสใบสมัคร' }, { status: 400 });
    }

    const { data: sa, error: saErr } = await auth.admin
      .from('mediation_self_assessments')
      .select('id, year, round_id, stage1_resolution_status, stage1_avg_score, stage1_meeting_no, stage1_meeting_date, stage1_resolution_history')
      .eq('id', assessmentId)
      .maybeSingle();

    if (saErr || !sa) {
      return NextResponse.json({ error: 'ไม่พบใบสมัครศูนย์นี้ในระบบ' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const actorName = auth.profile.name || auth.profile.unit_code || auth.profile.email;
    const prevHistory: Stage1ResolutionHistoryItem[] = Array.isArray(sa.stage1_resolution_history)
      ? sa.stage1_resolution_history
      : [];

    if (action === 'unlock') {
      const reason = String(body.reason || '').trim();
      if (!reason) {
        return NextResponse.json({ error: 'กรุณาระบุเหตุผลการปลดล็อกมติเพื่อเก็บเป็นประวัติการแก้ไข' }, { status: 400 });
      }
      const nextHistory: Stage1ResolutionHistoryItem[] = [
        ...prevHistory,
        {
          action: 'unlocked',
          actor_id: auth.profile.id,
          actor_name: actorName,
          at: nowIso,
          score: sa.stage1_avg_score !== null ? Number(sa.stage1_avg_score) : null,
          meeting_no: sa.stage1_meeting_no || null,
          meeting_date: sa.stage1_meeting_date || null,
          reason,
        },
      ];
      const { error: uErr } = await auth.admin
        .from('mediation_self_assessments')
        .update({
          stage1_resolution_status: 'in_progress',
          stage1_resolution_history: nextHistory,
          updated_at: nowIso,
        })
        .eq('id', assessmentId);
      if (uErr) return NextResponse.json({ error: uErr.message }, { status: 500 });
      return NextResponse.json({ ok: true, status: 'in_progress', history: nextHistory });
    }

    if (sa.stage1_resolution_status === 'resolved') {
      return NextResponse.json(
        { error: 'รับรองมติขั้นที่ 1 แล้ว หากต้องการแก้ไขกรุณากด "ปลดล็อกเพื่อแก้ไขมติ" ก่อน' },
        { status: 400 }
      );
    }

    const { data: roundRow } = sa.round_id
      ? await auth.admin.from('mediation_award_rounds').select('eligibility_config, stage1_criteria_config').eq('id', sa.round_id).maybeSingle()
      : await auth.admin.from('mediation_award_rounds').select('eligibility_config, stage1_criteria_config').eq('year', sa.year).maybeSingle();

    const sections = resolveAwardCriteria(roundRow?.stage1_criteria_config);
    const elig = resolveAwardEligibility(roundRow?.eligibility_config, sa.year || '2570');
    const passScore = Number(elig.stage1_pass_score || 65);
    const allItems = sections.flatMap((s) => s.items);
    const rawRes = body.stage1_resolution && typeof body.stage1_resolution === 'object' ? body.stage1_resolution : {};

    const cleanRes: Record<string, Stage1ResolutionEntry> = {};
    let totalScore = 0;
    let decidedCount = 0;

    for (const item of allItems) {
      const entry = rawRes[item.id];
      const hasScore = entry?.score !== null && entry?.score !== undefined && String(entry.score) !== '';
      const numScore = hasScore ? Number(entry.score) : null;
      const validScore =
        numScore !== null && Number.isFinite(numScore) && numScore >= 0 && numScore <= item.maxScore
          ? Number(numScore.toFixed(2))
          : null;

      if (validScore !== null) {
        totalScore += validScore;
        decidedCount += 1;
      }

      const decision =
        entry?.decision === 'adjusted' || entry?.decision === 'voted' ? entry.decision : 'agree_staff';

      cleanRes[item.id] = {
        decision,
        score: validScore,
        vote_summary: String(entry?.vote_summary || '').trim() || undefined,
        resolution_note: String(entry?.resolution_note || '').trim() || undefined,
      };
    }

    const meetingNo = String(body.stage1_meeting_no || '').trim() || null;
    const meetingDate = String(body.stage1_meeting_date || '').trim() || null;
    const meetingNote = String(body.stage1_meeting_note || '').trim() || null;
    const roundedTotal = Number(totalScore.toFixed(2));

    if (action === 'resolve') {
      if (decidedCount < allItems.length) {
        return NextResponse.json(
          { error: `กรุณาลงมติคะแนนให้ครบทั้ง ${allItems.length} ข้อ (ปัจจุบันครบแล้ว ${decidedCount}/${allItems.length} ข้อ)` },
          { status: 400 }
        );
      }
      if (!meetingNo || !meetingDate) {
        return NextResponse.json(
          { error: 'กรุณาระบุครั้งที่ประชุมและวันที่ประชุมก่อนกดรับรองมติขั้นที่ 1' },
          { status: 400 }
        );
      }
    }

    const isResolve = action === 'resolve';
    const nextHistory: Stage1ResolutionHistoryItem[] = isResolve
      ? [
          ...prevHistory,
          {
            action: 'resolved',
            actor_id: auth.profile.id,
            actor_name: actorName,
            at: nowIso,
            score: roundedTotal,
            meeting_no: meetingNo,
            meeting_date: meetingDate,
            reason: meetingNote,
          },
        ]
      : prevHistory;

    const patch: Record<string, any> = {
      stage1_resolution: cleanRes,
      stage1_resolution_status: isResolve ? 'resolved' : decidedCount > 0 ? 'in_progress' : 'pending',
      stage1_meeting_no: meetingNo,
      stage1_meeting_date: meetingDate,
      stage1_meeting_note: meetingNote,
      stage1_resolution_history: nextHistory,
      updated_at: nowIso,
    };

    if (isResolve) {
      patch.stage1_avg_score = roundedTotal;
      patch.stage1_passed = roundedTotal >= passScore;
      patch.stage1_resolved_by = auth.profile.id;
      patch.stage1_resolved_by_name = actorName;
      patch.stage1_resolved_at = nowIso;
    }

    const { error: saveErr } = await auth.admin
      .from('mediation_self_assessments')
      .update(patch)
      .eq('id', assessmentId);

    if (saveErr) return NextResponse.json({ error: saveErr.message }, { status: 500 });

    return NextResponse.json({
      ok: true,
      status: patch.stage1_resolution_status,
      final_score: roundedTotal,
      stage1_passed: isResolve ? roundedTotal >= passScore : null,
      history: nextHistory,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกมติขั้นที่ 1 ไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
