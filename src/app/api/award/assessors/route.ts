import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';
import { generateInviteToken, generateSixDigitPin, hashPin } from '@/lib/assessorAuth';

export async function GET(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  const { searchParams } = new URL(req.url);
  const year = (searchParams.get('year') || '').trim();

  let q = auth.admin
    .from('mediation_award_assessors')
    .select('id, round_year, full_name, organization, phone, email, invite_token, expires_at, status, last_login_at, created_at')
    .order('created_at', { ascending: false });
  if (year) q = q.eq('round_year', year);

  const [{ data: assessors, error }, { data: assigns }] = await Promise.all([
    q,
    year
      ? auth.admin.from('mediation_award_assignments').select('assessor_id, stage, status').eq('round_year', year)
      : auth.admin.from('mediation_award_assignments').select('assessor_id, stage, status'),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const statsMap = new Map<string, { assigned: number; submitted: number }>();
  for (const a of assigns || []) {
    const cur = statsMap.get(a.assessor_id) || { assigned: 0, submitted: 0 };
    cur.assigned += 1;
    if (a.status === 'submitted') cur.submitted += 1;
    statsMap.set(a.assessor_id, cur);
  }

  const rows = (assessors || []).map((a) => ({
    ...a,
    assigned_count: statsMap.get(a.id)?.assigned || 0,
    submitted_count: statsMap.get(a.id)?.submitted || 0,
  }));

  return NextResponse.json({ assessors: rows });
}

export async function POST(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  try {
    const body = (await req.json()) as Record<string, any>;
    const action = String(body.action || 'create');

    if (action === 'create') {
      const roundYear = String(body.round_year || '').trim();
      const fullName = String(body.full_name || '').trim();
      if (!roundYear || !fullName) {
        return NextResponse.json({ error: 'กรุณาระบุปีประกวดและชื่อ-สกุลคณะอนุกรรมการ' }, { status: 400 });
      }
      const ttlDays = Math.min(365, Math.max(1, Number(body.ttl_days) || 90));
      const inviteToken = generateInviteToken();
      const plainPin = generateSixDigitPin();
      const expiresAt = new Date(Date.now() + ttlDays * 86400 * 1000).toISOString();

      const { data, error } = await auth.admin
        .from('mediation_award_assessors')
        .insert({
          round_year: roundYear,
          full_name: fullName,
          organization: String(body.organization || '').trim() || null,
          phone: String(body.phone || '').replace(/\D/g, '').slice(0, 10) || null,
          email: String(body.email || '').trim().toLowerCase() || null,
          invite_token: inviteToken,
          pin_hash: hashPin(plainPin),
          expires_at: expiresAt,
          status: 'active',
          created_by: auth.user.id,
        })
        .select('id, round_year, full_name, organization, phone, email, invite_token, expires_at, status, created_at')
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({
        assessor: data,
        plainPin,
        invitePath: `/assessor?token=${inviteToken}`,
      });
    }

    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ error: 'ไม่พบรหัสคณะอนุกรรมการ' }, { status: 400 });

    if (action === 'reset_pin') {
      const plainPin = generateSixDigitPin();
      const ttlDays = Math.min(365, Math.max(1, Number(body.ttl_days) || 90));
      const expiresAt = new Date(Date.now() + ttlDays * 86400 * 1000).toISOString();
      const { data, error } = await auth.admin
        .from('mediation_award_assessors')
        .update({ pin_hash: hashPin(plainPin), expires_at: expiresAt, status: 'active', updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id, full_name, invite_token, expires_at')
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({
        assessor: data,
        plainPin,
        invitePath: `/assessor?token=${data.invite_token}`,
      });
    }

    if (action === 'toggle_status') {
      const nextStatus = body.status === 'revoked' ? 'revoked' : 'active';
      const { error } = await auth.admin
        .from('mediation_award_assessors')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true, status: nextStatus });
    }

    if (action === 'delete') {
      const { count } = await auth.admin
        .from('mediation_award_reviews')
        .select('id', { count: 'exact', head: true })
        .eq('assessor_id', id)
        .eq('status', 'submitted');
      if ((count || 0) > 0) {
        return NextResponse.json(
          { error: 'คณะอนุกรรมการท่านนี้ส่งผลคะแนนแล้ว ไม่สามารถลบได้ (กรุณาใช้ปุ่มระงับลิงก์แทน)' },
          { status: 400 }
        );
      }
      const { error } = await auth.admin.from('mediation_award_assessors').delete().eq('id', id);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'ไม่รองรับคำสั่งที่ระบุ' }, { status: 400 });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด' }, { status: 500 });
  }
}
