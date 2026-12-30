import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { computeAwardTier, resolveAwardTiers } from '@/config/awardStage2Criteria';
import { resolveAwardEligibility } from '@/config/awardCriteria';

export const ASSESSOR_COOKIE_NAME = 'umd_assessor_session';
const SESSION_TTL_SEC = 12 * 60 * 60; // 12 ชั่วโมง

function getSigningSecret(): string {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.DATABASE_URL || '';
  if (!base) throw new Error('Missing server signing secret');
  return crypto.createHash('sha256').update(`umd-assessor-v1:${base}`).digest('hex');
}

export function generateInviteToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function generateSixDigitPin(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin.trim(), salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(pin.trim(), salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function signAssessorSession(assessorId: string, roundYear: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const payload = `${assessorId}|${roundYear}|${exp}`;
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `${payload}|${sig}`;
}

export function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export interface AssessorSessionPayload {
  assessorId: string;
  roundYear: string;
  exp: number;
}

export function verifyAssessorSessionCookie(req: Request): AssessorSessionPayload | null {
  const cookies = parseCookies(req.headers.get('cookie'));
  const raw = cookies[ASSESSOR_COOKIE_NAME];
  if (!raw) return null;
  const parts = raw.split('|');
  if (parts.length !== 4) return null;
  const [assessorId, roundYear, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!assessorId || !roundYear || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${assessorId}|${roundYear}|${expStr}`)
    .digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { assessorId, roundYear, exp };
}

export function buildSessionSetCookieHeader(value: string, clear = false): string {
  const isProd = process.env.NODE_ENV === 'production';
  const maxAge = clear ? 0 : SESSION_TTL_SEC;
  const parts = [
    `${ASSESSOR_COOKIE_NAME}=${clear ? '' : encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (isProd) parts.push('Secure');
  return parts.join('; ');
}

/** คำนวณคะแนนเฉลี่ยขั้นที่ 1, สถานะผ่านขั้นที่ 1, คะแนนเฉลี่ยขั้นที่ 2 และระดับรางวัลอัตโนมัติ */
export async function recalculateAssessmentAwardScores(
  admin: SupabaseClient,
  assessmentId: string
): Promise<void> {
  const { data: sa } = await admin
    .from('mediation_self_assessments')
    .select('id, year, round_id, stage1_resolution_status, stage1_avg_score, stage1_passed')
    .eq('id', assessmentId)
    .maybeSingle();
  if (!sa) return;

  const [{ data: roundRow }, { data: reviews }] = await Promise.all([
    sa.round_id
      ? admin.from('mediation_award_rounds').select('eligibility_config, award_tiers_config').eq('id', sa.round_id).maybeSingle()
      : admin.from('mediation_award_rounds').select('eligibility_config, award_tiers_config').eq('year', sa.year).maybeSingle(),
    admin
      .from('mediation_award_reviews')
      .select('stage, total_score, status')
      .eq('assessment_id', assessmentId)
      .eq('status', 'submitted'),
  ]);

  const elig = resolveAwardEligibility(roundRow?.eligibility_config, sa.year || '2570');
  const tiers = resolveAwardTiers(roundRow?.award_tiers_config);

  const s1Scores = (reviews || []).filter((r) => r.stage === 'stage1_doc').map((r) => Number(r.total_score) || 0);
  const s2Scores = (reviews || []).filter((r) => r.stage === 'stage2_site_visit').map((r) => Number(r.total_score) || 0);

  // หากขั้นที่ 1 รับรองมติที่ประชุมแล้ว ให้ยึดคะแนนมติที่ประชุมเป็นหลัก (ไม่ให้คะแนนล่วงหน้ารายคนมาเขียนทับ)
  const isStage1Resolved = sa.stage1_resolution_status === 'resolved';
  const stage1Avg = isStage1Resolved
    ? (sa.stage1_avg_score !== null ? Number(sa.stage1_avg_score) : null)
    : s1Scores.length > 0
      ? Number((s1Scores.reduce((a, b) => a + b, 0) / s1Scores.length).toFixed(2))
      : null;
  const stage1Passed = stage1Avg !== null ? stage1Avg >= elig.stage1_pass_score : null;
  const stage2Avg = s2Scores.length > 0 ? Number((s2Scores.reduce((a, b) => a + b, 0) / s2Scores.length).toFixed(2)) : null;
  const finalTier = stage2Avg !== null ? computeAwardTier(stage2Avg, tiers) : null;

  await admin
    .from('mediation_self_assessments')
    .update({
      stage1_avg_score: stage1Avg,
      stage1_passed: stage1Passed,
      stage2_avg_score: stage2Avg,
      final_award_tier: finalTier,
      updated_at: new Date().toISOString(),
    })
    .eq('id', assessmentId);
}
