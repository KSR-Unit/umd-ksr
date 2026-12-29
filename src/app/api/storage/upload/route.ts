import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { DEFAULT_AWARD_DRIVE_FOLDER_ID, extractGoogleDriveFolderId } from '@/lib/driveFolderUrl';

const DEFAULT_GDRIVE_FOLDER_ID = '1wVwbI4I_5-90dycLVKANvqfjz4AZtK4I';

function cleanAreaPart(v?: string | null, stripRe?: RegExp): string {
  const s = String(v || '').trim();
  return stripRe ? s.replace(stripRe, '').trim() : s;
}

function buildAwardCenterFolderName(
  centerCode: string,
  subdistrict?: string | null,
  district?: string | null,
  province?: string | null
): string {
  const code = centerCode.trim() || 'ไม่ระบุรหัสศูนย์';
  const prov = cleanAreaPart(province, /^(จังหวัด|จ\.)\s*/);
  const dist = cleanAreaPart(district, /^(อำเภอ|อ\.|เขต)\s*/);
  const sub = cleanAreaPart(subdistrict, /^(ตำบล|ต\.|แขวง)\s*/);
  const isBkk = prov === 'กรุงเทพมหานคร' || prov === 'กทม.' || prov === 'กทม';

  const parts: string[] = [];
  if (isBkk) {
    parts.push('กทม.');
    if (dist) parts.push(`เขต${dist}`);
    if (sub) parts.push(`แขวง${sub}`);
  } else {
    if (prov) parts.push(`จ.${prov}`);
    if (dist) parts.push(`อ.${dist}`);
    if (sub) parts.push(`ต.${sub}`);
  }
  parts.push(code);
  return parts.join(' ').replace(/[\/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
}

function formatBangkokBuddhistTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
  const beYear = Number(get('year')) + 543;
  return `${beYear}${get('month')}${get('day')}-${get('hour')}${get('minute')}`;
}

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
    let targetFolderId = isAward
      ? DEFAULT_AWARD_DRIVE_FOLDER_ID
      : process.env.GAS_DRIVE_FOLDER_ID || DEFAULT_GDRIVE_FOLDER_ID;

    let driveSubFolder = subFolder;
    let driveSubFolders: string[] | undefined;
    let driveFileName = body.fileName;

    if (isAward) {
      // รูปแบบ folderPrefix: award_2570_1_1 หรือ award_1_1
      const yearMatch = subFolder.match(/^award_(\d{4})_(.+)$/);
      const awardYear = yearMatch?.[1] || subFolder.match(/\d{4}/)?.[0] || String(new Date().getFullYear() + 543);
      const rawItem = yearMatch?.[2] || subFolder.replace(/^award_/, '');
      const itemLabel = rawItem.replace(/_/g, '.');

      const [{ data: roundRow }, { data: prof }] = await Promise.all([
        admin
          .from('mediation_award_rounds')
          .select('eligibility_config')
          .eq('year', awardYear)
          .maybeSingle(),
        admin
          .from('app_user_profiles')
          .select('unit_code, center_code, legacy_center_key, subdistrict, district, province')
          .eq('id', userData.user.id)
          .maybeSingle(),
      ]);

      const customFolderId = extractGoogleDriveFolderId(
        (roundRow?.eligibility_config as { drive_folder_url?: string } | null)?.drive_folder_url
      );
      if (customFolderId) targetFolderId = customFolderId;

      const lookupCode = (prof?.center_code || prof?.unit_code || '').trim();
      const { data: centerRow } = prof?.legacy_center_key
        ? await admin
            .from('mediation_centers')
            .select('center_code, subdistrict, district, province')
            .eq('legacy_rowkey', prof.legacy_center_key)
            .maybeSingle()
        : lookupCode
          ? await admin
              .from('mediation_centers')
              .select('center_code, subdistrict, district, province')
              .ilike('center_code', lookupCode)
              .maybeSingle()
          : { data: null };

      const centerCode = (centerRow?.center_code || lookupCode || userData.user.id.slice(0, 8)).trim();
      const centerFolderName = buildAwardCenterFolderName(
        centerCode,
        centerRow?.subdistrict || prof?.subdistrict,
        centerRow?.district || prof?.district,
        centerRow?.province || prof?.province
      );

      const ext = body.fileName.includes('.') ? body.fileName.split('.').pop() : 'pdf';
      const stamp = formatBangkokBuddhistTimestamp();
      driveSubFolder = awardYear;
      driveSubFolders = [awardYear, centerFolderName];
      driveFileName = `ข้อ ${itemLabel}_${stamp}_${centerCode}.${ext}`;
    }

    const res = await fetch(bridgeUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: bridgeSecret,
        folderId: targetFolderId,
        subFolder: driveSubFolder,
        ...(driveSubFolders ? { subFolders: driveSubFolders } : {}),
        fileName: driveFileName,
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
