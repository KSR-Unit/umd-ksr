export const DEFAULT_AWARD_DRIVE_FOLDER_ID = '1ivYHhFnlyhMcKDS3jwAyKmwVt2LPruNk';
export const DEFAULT_AWARD_DRIVE_FOLDER_URL = `https://drive.google.com/drive/folders/${DEFAULT_AWARD_DRIVE_FOLDER_ID}`;

/**
 * แกะ Google Drive Folder ID จากลิงก์โฟลเดอร์ หรือรหัสโฟลเดอร์โดยตรง
 * ปฏิเสธลิงก์ไฟล์ (/file/d/...) หรือ URL ที่ไม่ใช่โฟลเดอร์ Google Drive
 */
export function extractGoogleDriveFolderId(input?: string | null): string | null {
  const raw = String(input || '').trim();
  if (!raw) return null;

  // กรณีวางรหัสโฟลเดอร์ตรงๆ
  if (/^[a-zA-Z0-9_-]{15,80}$/.test(raw)) {
    return raw;
  }

  // ปฏิเสธลิงก์ไฟล์เดี่ยวชัดเจน
  if (/\/file\/d\//i.test(raw) || /docs\.google\.com\//i.test(raw)) {
    return null;
  }

  // รูปแบบมาตรฐาน: https://drive.google.com/drive/folders/<ID> หรือ /drive/u/0/folders/<ID>
  const folderMatch = raw.match(/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]{10,80})/i);
  if (folderMatch?.[1]) {
    return folderMatch[1];
  }

  // รูปแบบสำรอง: https://drive.google.com/open?id=<ID>
  const openMatch = raw.match(/drive\.google\.com\/open\?(?:[^#]*&)?id=([a-zA-Z0-9_-]{10,80})/i);
  if (openMatch?.[1]) {
    return openMatch[1];
  }

  return null;
}
