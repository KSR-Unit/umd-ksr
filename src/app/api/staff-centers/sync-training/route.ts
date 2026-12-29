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

    const nil = '00000000-0000-0000-0000-000000000000';
    for (const tbl of [
      'mediation_award_reviews',
      'mediation_award_assignments',
      'mediation_award_assessors',
      'mediation_self_assessments',
      'mediation_center_assessments',
      'mediation_center_committees',
      'mediation_centers',
    ]) {
      await admin.from(tbl).delete().neq('id', nil);
    }

    // ล้างไฟล์ซ้อมมือใน Supabase Storage บักเก็ต documents ฝั่งเทรนนิ่ง
    const listRecursive = async (prefix: string): Promise<string[]> => {
      const { data } = await admin.storage.from('documents').list(prefix, { limit: 1000 });
      if (!data?.length) return [];
      const out: string[] = [];
      for (const item of data) {
        const full = prefix ? `${prefix}/${item.name}` : item.name;
        if (item.id === null) out.push(...(await listRecursive(full)));
        else out.push(full);
      }
      return out;
    };
    const storedPaths = await listRecursive('');
    for (let i = 0; i < storedPaths.length; i += 100) {
      await admin.storage.from('documents').remove(storedPaths.slice(i, i + 100));
    }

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
