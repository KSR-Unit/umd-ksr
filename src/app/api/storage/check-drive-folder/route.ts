import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';
import { DEFAULT_AWARD_DRIVE_FOLDER_ID, extractGoogleDriveFolderId } from '@/lib/driveFolderUrl';

export async function POST(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  try {
    const body = (await req.json()) as { drive_folder_url?: string };
    const rawUrl = String(body.drive_folder_url || '').trim();
    const folderId = rawUrl ? extractGoogleDriveFolderId(rawUrl) : DEFAULT_AWARD_DRIVE_FOLDER_ID;

    if (!folderId) {
      return NextResponse.json(
        {
          ok: false,
          error: 'ลิงก์ไม่ถูกต้อง กรุณาวางลิงก์โฟลเดอร์ Google Drive (รูปแบบ https://drive.google.com/drive/folders/...)',
        },
        { status: 400 }
      );
    }

    const bridgeUrl = process.env.GAS_DRIVE_BRIDGE_URL;
    const bridgeSecret = process.env.GAS_DRIVE_SECRET;
    if (!bridgeUrl || !bridgeSecret) {
      return NextResponse.json({
        ok: true,
        mode: 'fallback',
        folderId,
        message: 'รูปแบบลิงก์โฟลเดอร์ถูกต้อง (สภาพแวดล้อมนี้ไม่ได้เชื่อมต่อ Google Apps Script จึงเก็บไฟล์ทดสอบลงพื้นที่สำรองแทน)',
      });
    }

    const res = await fetch(bridgeUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: bridgeSecret,
        action: 'checkFolder',
        folderId,
      }),
    });

    const result = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      folderName?: string;
      scriptEmail?: string;
      canWrite?: boolean;
      error?: string;
    };

    if (result.error === 'Missing file payload') {
      return NextResponse.json(
        {
          ok: false,
          needsScriptUpdate: true,
          folderId,
          error:
            'รูปแบบลิงก์ถูกต้อง แต่ Google Apps Script ยังเป็นเวอร์ชันเดิม กรุณาอัปเดตโค้ด Main.js และกด Deploy แบบ New version ก่อนทดสอบอีกครั้ง',
        },
        { status: 409 }
      );
    }

    if (!res.ok || !result.ok) {
      return NextResponse.json(
        {
          ok: false,
          folderId,
          scriptEmail: result.scriptEmail || undefined,
          error: result.error || 'ไม่สามารถเข้าถึงโฟลเดอร์ Google Drive ที่ระบุได้',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: 'gdrive',
      folderId,
      folderName: result.folderName || folderId,
      scriptEmail: result.scriptEmail || undefined,
      message: `เชื่อมต่อสำเร็จ: โฟลเดอร์ "${result.folderName || folderId}" พร้อมรับไฟล์${result.scriptEmail ? ` (ผ่านบัญชี ${result.scriptEmail})` : ''}`,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'ทดสอบการเชื่อมต่อโฟลเดอร์ไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
