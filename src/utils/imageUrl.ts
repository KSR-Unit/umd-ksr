/**
 * แปลงลิงก์รูปภาพจาก Google Drive (/file/d/<id>/view หรือ ?id=<id>)
 * ให้สามารถแสดงผลในแท็ก <img> ได้โดยตรง ส่วน URL รูปภาพปกติคืนค่าเดิม
 */
export function toDisplayImageUrl(url?: string | null, size = 'w800'): string {
  const raw = String(url || '').trim();
  if (!raw) return '';

  const fileMatch = raw.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${fileMatch[1]}&sz=${size}`;
  }

  const openMatch = raw.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (openMatch?.[1]) {
    return `https://drive.google.com/thumbnail?id=${openMatch[1]}&sz=${size}`;
  }

  return raw;
}
