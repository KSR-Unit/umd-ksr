import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';

/**
 * API สำหรับผู้ดูแลระบบและกลุ่มงานสนับสนุนศูนย์ฯ สั่งซิงค์ข้อมูลจาก Google Sheets ผ่าน GitHub Actions
 */
export async function POST(req: Request) {
  try {
    const auth = await requireRegistryStaff(req, { adminOnly: true });
    if ('response' in auth) return auth.response;

    const ghToken = process.env.GITHUB_SYNC_TOKEN;
    const ghRepo = process.env.GITHUB_SYNC_REPO || 'KSR-Unit/umd-ksr';
    if (ghToken) {
      const ghRes = await fetch(
        `https://api.github.com/repos/${ghRepo}/actions/workflows/sync-sheets.yml/dispatches`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${ghToken}`,
            Accept: 'application/vnd.github+json',
          },
          body: JSON.stringify({ ref: 'main' }),
        }
      );
      if (!ghRes.ok) {
        const txt = await ghRes.text();
        return NextResponse.json({ error: `สั่งซิงค์ผ่าน GitHub Actions ไม่สำเร็จ: ${txt}` }, { status: 502 });
      }
      return NextResponse.json({
        ok: true,
        message: 'ส่งคำสั่งซิงค์ข้อมูลจาก Google Sheets แล้ว (กำลังประมวลผลเบื้องหลังประมาณ 1-2 นาที)',
      });
    }

    return NextResponse.json(
      {
        error:
          'ยังไม่ได้ตั้งค่า GITHUB_SYNC_TOKEN ในระบบ (แนะนำให้สั่งซิงค์ผ่าน GitHub Actions เพื่อไม่ให้ติด Timeout ของ Vercel)',
      },
      { status: 400 }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการซิงค์ข้อมูล' },
      { status: 500 }
    );
  }
}
