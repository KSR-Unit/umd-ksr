import { NextResponse } from 'next/server';
import { requireRegistryStaff } from '@/lib/serverAuthGuard';

/**
 * ปิดการใช้งานการซิงค์ทะเบียนศูนย์จาก Google Sheets ถาวรแล้ว
 * ระบบใช้ฐานข้อมูลกลาง UMD เป็นแหล่งข้อมูลหลักเพียงแห่งเดียวเพื่อป้องกันการเขียนทับข้อมูล
 */
export async function POST(req: Request) {
  const auth = await requireRegistryStaff(req, { adminOnly: true });
  if ('response' in auth) return auth.response;

  return NextResponse.json(
    {
      error:
        'ปิดใช้งานการซิงค์ข้อมูลจาก Google Sheets ถาวรแล้ว ระบบใช้ฐานข้อมูลกลาง UMD เป็นแหล่งข้อมูลหลักเพียงแห่งเดียว',
    },
    { status: 410 }
  );
}
