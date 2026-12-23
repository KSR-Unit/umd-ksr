import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';
import { isTrainingEnv } from '@/utils/env';

/**
 * API สำหรับรีเซ็ตและซิงค์ข้อมูลฝึกอบรม (อนุญาตเฉพาะสภาพแวดล้อม Training เท่านั้น)
 */
export async function POST(req: Request) {
  try {
    if (!isTrainingEnv()) {
      return NextResponse.json(
        { error: 'ไม่อนุญาตให้สั่งรีเซ็ตข้อมูลในระบบใช้งานจริง (Production)' },
        { status: 403 }
      );
    }

    const auth = await requireRegistryStaff(req, { adminOnly: true });
    if ('response' in auth) return auth.response;
    const { admin } = auth;

    const ghToken = process.env.GITHUB_SYNC_TOKEN;
    const ghRepo = process.env.GITHUB_SYNC_REPO || 'KSR-Unit/umd-ksr';
    if (!ghToken) {
      return NextResponse.json(
        { error: 'ยังไม่ได้ตั้งค่า GITHUB_SYNC_TOKEN ในระบบ' },
        { status: 400 }
      );
    }

    await admin.from('mediation_center_assessments').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await admin.from('mediation_center_committees').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await admin.from('mediation_centers').delete().neq('id', '00000000-0000-0000-0000-000000000000');

    const ghRes = await fetch(
      `https://api.github.com/repos/${ghRepo}/actions/workflows/sync-training-data.yml/dispatches`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ghToken}`,
          Accept: 'application/vnd.github+json',
        },
        body: JSON.stringify({ ref: 'training' }),
      }
    );

    if (!ghRes.ok) {
      const txt = await ghRes.text();
      return NextResponse.json({ error: `สั่งรีเซ็ต Training ไม่สำเร็จ: ${txt}` }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      message: 'ส่งคำสั่งรีเซ็ตและซิงค์ข้อมูลฝั่ง Training แล้ว (กำลังทำงานเบื้องหลัง 1-2 นาที)',
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการรีเซ็ต Training' },
      { status: 500 }
    );
  }
}
