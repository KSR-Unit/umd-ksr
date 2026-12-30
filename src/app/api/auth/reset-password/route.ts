import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isTrainingEnv } from '@/utils/env';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';

/**
 * รีเซ็ตรหัสผ่านสำหรับบัญชีระดับศูนย์ (role = 'user' เท่านั้น)
 * ไม่อนุญาตให้รีเซ็ตบัญชีเจ้าหน้าที่ (admin / subadmin) ผ่านช่องทางสาธารณะ
 */
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = checkRateLimit('reset-password-ip', ip, 8, 15 * 60 * 1000);
    if (!ipLimit.allowed) return ipLimit.response;

    const { username, chairmanNationalId, newPassword } = await request.json();
    if (!username || !chairmanNationalId || !newPassword) {
      return NextResponse.json({ error: 'กรุณากรอกข้อมูลให้ครบทุกช่อง' }, { status: 400 });
    }
    if (String(newPassword).length < 6) {
      return NextResponse.json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' }, { status: 400 });
    }

    const isTraining = isTrainingEnv();
    const classroomPin = process.env.TRAINING_CLASSROOM_PIN || '2570';
    const cleanUser = String(username).trim();
    const cleanSecret = String(chairmanNationalId).trim().replace(/\D/g, '');
    const sbAdmin = getSupabaseAdmin();

    let query = sbAdmin
      .from('app_user_profiles')
      .select('id, email, role, chairman_national_id, phone, status')
      .eq('status', 'เปิด')
      .eq('role', 'user');

    query = cleanUser.includes('@')
      ? query.ilike('email', cleanUser)
      : query.ilike('unit_code', cleanUser);

    const { data: profile, error } = await query.maybeSingle();
    if (error || !profile) {
      return NextResponse.json(
        { error: 'ไม่พบบัญชีศูนย์ผู้ใช้งานนี้ หรือบัญชีไม่อยู่ในสถานะเปิดใช้งาน' },
        { status: 404 }
      );
    }

    if (isTraining) {
      const dbPhone = (profile.phone || '').replace(/\D/g, '');
      const validPin = String(chairmanNationalId).trim() === classroomPin;
      const validPhone = Boolean(dbPhone && dbPhone === cleanSecret);
      if (!validPin && !validPhone) {
        return NextResponse.json({ error: 'รหัส PIN ห้องอบรม หรือเบอร์โทรศัพท์ไม่ถูกต้อง' }, { status: 400 });
      }
    } else {
      if (!isValidThaiCitizenId(cleanSecret)) {
        return NextResponse.json({ error: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้องตามสูตรตรวจสอบ' }, { status: 400 });
      }
      const dbId = (profile.chairman_national_id || '').replace(/\D/g, '');
      if (!dbId) {
        return NextResponse.json(
          { error: 'ศูนย์นี้ยังไม่ได้บันทึกเลขบัตรประชาชนประธานศูนย์ กรุณาติดต่อเจ้าหน้าที่ สยจ. จังหวัด' },
          { status: 400 }
        );
      }
      if (dbId !== cleanSecret) {
        return NextResponse.json({ error: 'เลขบัตรประชาชนประธานศูนย์ไม่ถูกต้อง' }, { status: 400 });
      }
    }

    const { error: resetErr } = await sbAdmin.auth.admin.updateUserById(profile.id, {
      password: String(newPassword),
    });
    if (resetErr) {
      return NextResponse.json({ error: resetErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: 'ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว สามารถเข้าสู่ระบบได้ทันที',
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดบนเซิร์ฟเวอร์';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
