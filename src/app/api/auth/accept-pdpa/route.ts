import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/serverAuthGuard';

const CURRENT_PDPA_VERSION = '2569-v1';

/**
 * บันทึกการรับทราบประกาศคุ้มครองข้อมูลส่วนบุคคล (PDPA) ของผู้ใช้งานฝั่งศูนย์ไกล่เกลี่ยฯ
 * บันทึกลงฐานข้อมูล Supabase จริงทั้ง app_user_profiles และ mediation_center_committees (ถ้าผูกบัญชีแล้ว)
 */
export async function POST(req: Request) {
  try {
    const auth = await requireAuthenticatedUser(req);
    if ('response' in auth) return auth.response;

    const body = (await req.json().catch(() => ({}))) as { accepted?: boolean };
    if (body.accepted !== true) {
      return NextResponse.json(
        { error: 'กรุณากดยืนยันรับทราบประกาศคุ้มครองข้อมูลส่วนบุคคลก่อนดำเนินการต่อ' },
        { status: 400 }
      );
    }

    const acceptedAt = new Date().toISOString();
    const { error: profErr } = await auth.admin
      .from('app_user_profiles')
      .update({
        pdpa_accepted_at: acceptedAt,
        pdpa_accepted_version: CURRENT_PDPA_VERSION,
        updated_at: acceptedAt,
      })
      .eq('id', auth.user.id);

    if (profErr) {
      return NextResponse.json({ error: `บันทึกการรับทราบ PDPA ไม่สำเร็จ: ${profErr.message}` }, { status: 500 });
    }

    await auth.admin
      .from('mediation_center_committees')
      .update({
        pdpa_accepted_at: acceptedAt,
        updated_at: acceptedAt,
      })
      .eq('auth_user_id', auth.user.id)
      .is('pdpa_accepted_at', null);

    return NextResponse.json({
      ok: true,
      pdpa_accepted_at: acceptedAt,
      pdpa_accepted_version: CURRENT_PDPA_VERSION,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกข้อมูล' },
      { status: 500 }
    );
  }
}
