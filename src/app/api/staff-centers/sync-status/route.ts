import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';

/**
 * ตรวจสอบสถานะล่าสุดของ GitHub Actions Workflow สำหรับปุ่มซิงค์ (เฉพาะเจ้าหน้าที่ทะเบียนศูนย์)
 */
export async function GET(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  const ghToken = process.env.GITHUB_SYNC_TOKEN;
  const ghRepo = process.env.GITHUB_SYNC_REPO || 'KSR-Unit/umd-ksr';
  if (!ghToken) {
    return NextResponse.json({ status: 'unknown' });
  }

  const res = await fetch(`https://api.github.com/repos/${ghRepo}/actions/runs?per_page=1`, {
    headers: {
      Authorization: `Bearer ${ghToken}`,
      Accept: 'application/vnd.github+json',
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    return NextResponse.json({ status: 'unknown' });
  }
  const data = await res.json();
  const run = data.workflow_runs?.[0];
  return NextResponse.json({
    status: run?.status || 'unknown',
    conclusion: run?.conclusion || null,
  });
}
