import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

const DEFAULT_GDRIVE_FOLDER_ID = '1wVwbI4I_5-90dycLVKANvqfjz4AZtK4I';
const AWARD_GDRIVE_FOLDER_ID = '1ivYHhFnlyhMcKDS3jwAyKmwVt2LPruNk';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json({ ok: false, error: 'กรุณาเข้าสู่ระบบก่อนอัปโหลดไฟล์' }, { status: 401 });
    }

    const admin = getSupabaseAdmin();
    const { data: userData, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !userData?.user) {
      return NextResponse.json({ ok: false, error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }, { status: 401 });
    }

    const bridgeUrl = process.env.GAS_DRIVE_BRIDGE_URL;
    const bridgeSecret = process.env.GAS_DRIVE_SECRET;
    if (!bridgeUrl || !bridgeSecret) {
      return NextResponse.json({ ok: false, fallback: true }, { status: 503 });
    }

    const body = (await req.json()) as {
      fileName?: string;
      mimeType?: string;
      base64?: string;
      folderPrefix?: string;
    };

    if (!body.fileName || !body.base64 || !body.mimeType) {
      return NextResponse.json({ ok: false, error: 'ข้อมูลไฟล์ไม่ครบถ้วน' }, { status: 400 });
    }

    const subFolder = (body.folderPrefix || 'general').replace(/[^a-zA-Z0-9_-]/g, '');
    const isAward = subFolder.startsWith('award');
    const targetFolderId = isAward
      ? AWARD_GDRIVE_FOLDER_ID
      : process.env.GAS_DRIVE_FOLDER_ID || DEFAULT_GDRIVE_FOLDER_ID;
    const driveSubFolder = isAward
      ? subFolder.match(/\d{4}/)?.[0] || String(new Date().getFullYear() + 543)
      : subFolder;

    const res = await fetch(bridgeUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: bridgeSecret,
        folderId: targetFolderId,
        subFolder: driveSubFolder,
        fileName: body.fileName,
        mimeType: body.mimeType,
        base64: body.base64,
      }),
    });

    const result = (await res.json()) as { ok?: boolean; url?: string; error?: string };
    if (!res.ok || !result.ok || !result.url) {
      return NextResponse.json(
        { ok: false, error: result.error || 'ส่งไฟล์เข้า Google Drive ไม่สำเร็จ' },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true, url: result.url, provider: 'gdrive' });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการอัปโหลด' },
      { status: 500 }
    );
  }
}
