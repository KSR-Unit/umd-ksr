import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';
import { AWARD_CRITERIA_SECTIONS, DEFAULT_AWARD_CONSENTS_2570, DEFAULT_AWARD_ELIGIBILITY_2570 } from '@/config/awardCriteria';
import { AWARD_STAGE2_CRITERIA_SECTIONS, DEFAULT_AWARD_TIERS_2570 } from '@/config/awardStage2Criteria';

async function syncLegacyAwardSettings(admin: any, round: any) {
  await admin.from('mediation_award_settings').upsert({
    id: 1,
    target_year: round.year,
    start_date: round.start_date || null,
    end_date: round.end_date || null,
    welcome_message: round.welcome_message || null,
    regulation_link: round.regulation_link || null,
    eligibility_config: round.eligibility_config || null,
    criteria_config: round.stage1_criteria_config || null,
    consent_config: round.consent_config || null,
    updated_at: new Date().toISOString(),
  });
}

export async function GET(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  const [{ data: rounds, error }, { data: subs }] = await Promise.all([
    auth.admin.from('mediation_award_rounds').select('*').order('year', { ascending: false }),
    auth.admin.from('mediation_self_assessments').select('year'),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const subCounts = new Map<string, number>();
  for (const s of subs || []) {
    const y = String(s.year || '').trim();
    subCounts.set(y, (subCounts.get(y) || 0) + 1);
  }

  return NextResponse.json({
    rounds: (rounds || []).map((r) => ({ ...r, submission_count: subCounts.get(String(r.year)) || 0 })),
  });
}

export async function POST(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  try {
    const body = (await req.json()) as Record<string, any>;
    const action = String(body.action || '');

    if (action === 'create_round') {
      const year = String(body.year || '').replace(/\D/g, '').trim();
      if (year.length !== 4) {
        return NextResponse.json({ error: 'กรุณาระบุปีงบประมาณ พ.ศ. 4 หลัก (เช่น 2571)' }, { status: 400 });
      }
      const cloneYear = String(body.clone_from_year || '').trim();
      const { data: src } = cloneYear
        ? await auth.admin.from('mediation_award_rounds').select('*').eq('year', cloneYear).maybeSingle()
        : { data: null };

      const prevEvalYear = String((parseInt(year, 10) || 2571) - 1);
      const baseElig = src?.eligibility_config && typeof src.eligibility_config === 'object'
        ? { ...src.eligibility_config, required_eval_year: prevEvalYear, registered_before_date: null }
        : { ...DEFAULT_AWARD_ELIGIBILITY_2570, required_eval_year: prevEvalYear };

      const { data, error } = await auth.admin
        .from('mediation_award_rounds')
        .insert({
          year,
          status: 'draft',
          start_date: body.start_date || null,
          end_date: body.end_date || null,
          welcome_message: src?.welcome_message || null,
          regulation_link: src?.regulation_link || null,
          eligibility_config: baseElig,
          stage1_criteria_config: src?.stage1_criteria_config || AWARD_CRITERIA_SECTIONS,
          stage2_criteria_config: src?.stage2_criteria_config || AWARD_STAGE2_CRITERIA_SECTIONS,
          consent_config: src?.consent_config || DEFAULT_AWARD_CONSENTS_2570,
          award_tiers_config: src?.award_tiers_config || DEFAULT_AWARD_TIERS_2570,
          is_active: false,
        })
        .select('*')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, round: data });
    }

    if (action === 'activate_round') {
      const roundId = String(body.id || '').trim();
      if (!roundId) return NextResponse.json({ error: 'ไม่พบรหัสรอบประกวด' }, { status: 400 });

      await auth.admin.from('mediation_award_rounds').update({ is_active: false }).neq('id', roundId);
      const { data: round, error } = await auth.admin
        .from('mediation_award_rounds')
        .update({ is_active: true, updated_at: new Date().toISOString() })
        .eq('id', roundId)
        .select('*')
        .single();

      if (error || !round) return NextResponse.json({ error: error?.message || 'เปิดใช้งานรอบไม่สำเร็จ' }, { status: 500 });
      await syncLegacyAwardSettings(auth.admin, round);
      return NextResponse.json({ ok: true, round });
    }

    if (action === 'update_round') {
      const roundId = String(body.id || '').trim();
      if (!roundId) return NextResponse.json({ error: 'ไม่พบรหัสรอบประกวด' }, { status: 400 });

      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (body.status && ['draft', 'open', 'reviewing', 'closed'].includes(body.status)) patch.status = body.status;
      if ('start_date' in body) patch.start_date = body.start_date || null;
      if ('end_date' in body) patch.end_date = body.end_date || null;
      if ('welcome_message' in body) patch.welcome_message = body.welcome_message || null;
      if ('regulation_link' in body) patch.regulation_link = body.regulation_link || null;
      if ('eligibility_config' in body && body.eligibility_config) patch.eligibility_config = body.eligibility_config;
      if ('stage1_criteria_config' in body) patch.stage1_criteria_config = body.stage1_criteria_config;
      if ('stage2_criteria_config' in body) patch.stage2_criteria_config = body.stage2_criteria_config;
      if ('award_tiers_config' in body && body.award_tiers_config) patch.award_tiers_config = body.award_tiers_config;

      const { data: round, error } = await auth.admin
        .from('mediation_award_rounds')
        .update(patch)
        .eq('id', roundId)
        .select('*')
        .single();

      if (error || !round) return NextResponse.json({ error: error?.message || 'อัปเดตรอบไม่สำเร็จ' }, { status: 500 });
      if (round.is_active) await syncLegacyAwardSettings(auth.admin, round);
      return NextResponse.json({ ok: true, round });
    }

    return NextResponse.json({ error: 'ไม่รองรับคำสั่งที่ระบุ' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}
