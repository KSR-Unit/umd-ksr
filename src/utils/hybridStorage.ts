import { supabase } from '@/lib/supabase';

const MAX_PDF_BYTES = 3 * 1024 * 1024; // 3 MB เพื่อความปลอดภัยของ Vercel payload เมื่อส่งเข้า Google Drive
const MAX_IMAGE_WIDTH = 1280;
const WEBP_QUALITY = 0.8;

/** ตรวจสอบประเภทและขนาดไฟล์ก่อนเก็บเข้าคิวรออัปโหลด */
export function validateHybridFile(file: File): string | null {
  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isImage && !isPdf) {
    return 'รองรับเฉพาะไฟล์รูปภาพ (JPG, PNG, WebP) หรือเอกสาร PDF เท่านั้น';
  }
  if (isPdf && file.size > MAX_PDF_BYTES) {
    return 'ไฟล์ PDF มีขนาดเกิน 3 MB กรุณาใช้โหมด "วางลิงก์คลาวด์" เพื่อความรวดเร็วและประหยัดพื้นที่';
  }
  return null;
}

/** บีบอัดรูปภาพฝั่งเบราว์เซอร์ให้กว้างไม่เกิน 1,280 px และแปลงเป็น WebP (Quality 0.8) */
export async function compressImageToWebP(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > MAX_IMAGE_WIDTH) {
        height = Math.round((height * MAX_IMAGE_WIDTH) / width);
        width = MAX_IMAGE_WIDTH;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('ไม่สามารถประมวลผลรูปภาพบนเบราว์เซอร์นี้ได้'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) reject(new Error('บีบอัดรูปภาพไม่สำเร็จ'));
          else resolve(blob);
        },
        'image/webp',
        WEBP_QUALITY
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ไฟล์รูปภาพเสียหายหรือไม่รองรับ'));
    };

    img.src = objectUrl;
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      resolve(res.includes(',') ? res.split(',')[1] : res);
    };
    reader.onerror = () => reject(new Error('อ่านข้อมูลไฟล์ไม่สำเร็จ'));
    reader.readAsDataURL(blob);
  });
}

function postJsonWithUploadProgress(
  url: string,
  token: string,
  payload: Record<string, unknown>,
  onUploadPct: (pct: number) => void
): Promise<{ status: number; data: { ok?: boolean; url?: string; fallback?: boolean; error?: string } }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onUploadPct(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        resolve({ status: xhr.status, data: JSON.parse(xhr.responseText || '{}') });
      } catch {
        resolve({ status: xhr.status, data: { ok: false, error: 'ตอบกลับจากเซิร์ฟเวอร์ไม่ถูกต้อง' } });
      }
    };
    xhr.onerror = () => reject(new Error('การเชื่อมต่อเครือข่ายขัดข้องระหว่างอัปโหลดไฟล์'));
    xhr.send(JSON.stringify(payload));
  });
}

/**
 * อัปโหลดไฟล์พร้อมรายงานความคืบหน้าจริง 0–100%
 * (0–15% บีบอัด/แปลงไฟล์, 15–85% ส่งข้อมูลจริงผ่าน XHR, 85–100% บันทึกลง Google Drive / Storage)
 */
export async function uploadHybridFileWithProgress(
  file: File,
  folderPrefix: string,
  userId: string,
  onProgress?: (pct: number) => void
): Promise<{ publicUrl: string; displayName: string }> {
  const errMsg = validateHybridFile(file);
  if (errMsg) throw new Error(errMsg);

  const isImage = file.type.startsWith('image/');
  onProgress?.(5);

  let uploadPayload: Blob | File = file;
  let ext = 'pdf';
  let contentType = 'application/pdf';

  if (isImage) {
    uploadPayload = await compressImageToWebP(file);
    ext = 'webp';
    contentType = 'image/webp';
  }
  onProgress?.(15);

  const safePrefix = folderPrefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'file';
  const fileName = `${userId.slice(0, 8)}_${safePrefix}_${Date.now()}.${ext}`;

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;

  if (token) {
    const base64 = await blobToBase64(uploadPayload);
    onProgress?.(22);

    const { data } = await postJsonWithUploadProgress(
      '/api/storage/upload',
      token,
      { fileName, mimeType: contentType, base64, folderPrefix: safePrefix },
      (xhrPct) => onProgress?.(Math.min(88, 22 + Math.round(xhrPct * 0.66)))
    );

    if (data.ok && data.url) {
      onProgress?.(100);
      return { publicUrl: data.url, displayName: file.name };
    }
    if (!data.fallback) {
      throw new Error(data.error || 'อัปโหลดไฟล์เข้า Google Drive ไม่สำเร็จ');
    }
  }

  onProgress?.(55);
  const path = `${userId}/${safePrefix}_${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('documents').upload(path, uploadPayload, {
    cacheControl: '3600',
    upsert: true,
    contentType,
  });

  if (error) throw new Error(`อัปโหลดไฟล์ไม่สำเร็จ: ${error.message}`);
  onProgress?.(100);

  const { data } = supabase.storage.from('documents').getPublicUrl(path);
  return { publicUrl: data.publicUrl, displayName: file.name };
}

export async function uploadHybridFile(
  file: File,
  folderPrefix: string,
  userId: string
): Promise<{ publicUrl: string; displayName: string }> {
  return uploadHybridFileWithProgress(file, folderPrefix, userId);
}

/** สั่งย้ายไฟล์เดิมของข้อย่อย อกตบ. บน Google Drive ลงถังขยะ (เรียกเฉพาะตอนกดบันทึก) */
export async function trashAwardDriveItem(folderPrefix: string): Promise<void> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) return;
  const safePrefix = folderPrefix.replace(/[^a-zA-Z0-9_-]/g, '');
  await fetch('/api/storage/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'trash_award_item', folderPrefix: safePrefix }),
  }).catch(() => {});
}
