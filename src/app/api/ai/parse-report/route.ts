import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/serverAuthGuard';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;
const MAX_STORY_LENGTH = 10_000;

interface FieldSpec {
  name: string;
  label: string;
  options?: string[];
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuthenticatedUser(request);
    if ('response' in auth) return auth.response;

    if (!GEMINI_API_KEY) {
      return NextResponse.json({ error: 'ยังไม่ได้ตั้งค่าคีย์ AI บนเซิร์ฟเวอร์' }, { status: 500 });
    }

    const { story, fields } = (await request.json()) as {
      story?: string;
      fields?: FieldSpec[];
    };

    if (!story?.trim() || !fields?.length) {
      return NextResponse.json({ error: 'กรุณาระบุข้อความสำหรับวิเคราะห์' }, { status: 400 });
    }
    if (story.length > MAX_STORY_LENGTH) {
      return NextResponse.json({ error: 'ข้อความยาวเกินกำหนด (สูงสุด 10,000 ตัวอักษร)' }, { status: 413 });
    }

    const fieldLines = fields
      .map((f) => {
        const opts = f.options?.length ? ` (เลือกจาก: ${f.options.join(', ')})` : '';
        return `- "${f.name}": ${f.label}${opts}`;
      })
      .join('\n');

    const prompt = `คุณคือผู้ช่วยสกัดข้อมูลรายงานของศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน
จงอ่านข้อความด้านล่าง (อาจเป็นข้อความรายงานจาก LINE หรือคำพูดถอดเสียง) แล้วสกัดค่าใส่ JSON ตามคีย์ที่กำหนดเท่านั้น:
${fieldLines}

กติกา:
1. วันที่ทุกช่องต้องแปลงปี พ.ศ. เป็น ค.ศ. ในรูปแบบ YYYY-MM-DD เสมอ (เช่น 15 มี.ค. 2569 -> 2026-03-15)
2. ตัวเลขจำนวนเงินให้ใส่เฉพาะตัวเลขอารบิกไม่มีลูกน้ำ
3. หากไม่พบข้อมูลของคีย์ใด ไม่ต้องใส่คีย์นั้นมาใน JSON

ข้อความต้นฉบับ:
"""
${story.trim()}
"""`;

    const res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });

    if (!res.ok) {
      return NextResponse.json({ error: 'บริการประมวลผล AI ขัดข้องชั่วคราว' }, { status: 502 });
    }

    const json = await res.json();
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return NextResponse.json({ error: 'ไม่สามารถสกัดข้อมูลจากข้อความนี้ได้' }, { status: 422 });
    }

    return NextResponse.json({ data: JSON.parse(rawText) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการวิเคราะห์ข้อความ';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
