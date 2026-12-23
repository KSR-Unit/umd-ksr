import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/serverAuthGuard';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;
const MAX_BASE64_LENGTH = 7 * 1024 * 1024; // รองรับไฟล์ขนาดสูงสุดประมาณ 5 MB

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser(request);
    if ('response' in auth) return auth.response;

    if (!GEMINI_API_KEY) {
      return NextResponse.json({ error: 'ยังไม่ได้ตั้งค่าคีย์ AI บนเซิร์ฟเวอร์' }, { status: 500 });
    }

    const { fileBase64, mimeType } = (await request.json()) as {
      fileBase64?: string;
      mimeType?: string;
    };

    if (!fileBase64) {
      return NextResponse.json({ error: 'กรุณาแนบไฟล์ภาพหรือ PDF ของใบเกียรติบัตร' }, { status: 400 });
    }

    if (fileBase64.length > MAX_BASE64_LENGTH) {
      return NextResponse.json({ error: 'ไฟล์มีขนาดใหญ่เกิน 5 MB กรุณาย่อขนาดก่อนสแกน' }, { status: 413 });
    }

    const safeMime =
      mimeType && ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mimeType)
        ? mimeType
        : 'image/webp';

    const prompt = `อ่านข้อความจากใบวุฒิบัตร/เกียรติบัตรภาษาไทยนี้ แล้วตอบกลับเป็น JSON เท่านั้น:
{
  "trainee_name": "ชื่อ-นามสกุลผู้รับเกียรติบัตร",
  "course_name": "ชื่อหลักสูตรการอบรม",
  "unit_training": "ชื่อหน่วยงานที่จัดหรือมอบวุฒิบัตร",
  "training_batch": "รุ่นที่อบรม (เฉพาะตัวเลขหรือข้อความสั้นๆ เช่น รุ่นที่ 1 หรือ 1)",
  "certificate_no": "เลขที่วุฒิบัตร / เลขทะเบียนวุฒิบัตร",
  "training_date": "วันที่เริ่มอบรม รูปแบบ ค.ศ. YYYY-MM-DD (ลบปี พ.ศ. ด้วย 543 เสมอ)",
  "end_date": "วันที่สิ้นสุดอบรม รูปแบบ ค.ศ. YYYY-MM-DD",
  "location": "สถานที่จัด หรือ ออนไลน์",
  "training_format": "เลือกตอบเฉพาะ 'ออนไลน์' หรือ 'ออนไซต์'"
}`;

    const res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ inlineData: { mimeType: safeMime, data: fileBase64 } }, { text: prompt }],
          },
        ],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'ไม่สามารถอ่านใบเกียรติบัตรได้ในขณะนี้' }, { status: 502 });
    }

    const json = await res.json();
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json({ error: 'ไม่พบข้อความในใบเกียรติบัตร' }, { status: 422 });
    }

    return NextResponse.json({ success: true, data: JSON.parse(rawText) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการสแกนเกียรติบัตร';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
