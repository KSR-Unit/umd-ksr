import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { isTrainingEnv } from '@/utils/env';

const KSR_PROD_URL = 'https://kqwrszghsuqgoqxjieqf.supabase.co';
const KSR_PROD_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtxd3Jzemdoc3VxZ29xeGppZXFmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5Nzk0MDMsImV4cCI6MjA5ODU1NTQwM30.cDkzwBwS_A1BSyneqg2nKlTJYlRvzmztyNU5tmGRkYQ';
const KSR_TRAIN_URL = 'https://afjhwpukehmlcklvzkfa.supabase.co';
const KSR_TRAIN_ANON = 'sb_publishable_56om9BD_dHXABuzGG2ZvFQ_SBSWFsIZ';

export async function POST(req: NextRequest) {
  try {
    const { ksrAccessToken, email: directEmail, password: directPassword } = (await req.json()) as {
      ksrAccessToken?: string;
      email?: string;
      password?: string;
    };

    const training = isTrainingEnv();
    const ksrUrl = process.env.KSR_SSO_SUPABASE_URL || (training ? KSR_TRAIN_URL : KSR_PROD_URL);
    const ksrAnon = process.env.KSR_SSO_SUPABASE_ANON_KEY || (training ? KSR_TRAIN_ANON : KSR_PROD_ANON);

    let tokenToUse = ksrAccessToken;
    let verifiedEmail = '';
    let verifiedMetaName = '';
    let verifiedMetaAvatar = '';

    if (!tokenToUse && directEmail && directPassword) {
      const ksrLogin = createClient(ksrUrl, ksrAnon, { auth: { persistSession: false } });
      const { data: signData, error: signErr } = await ksrLogin.auth.signInWithPassword({
        email: directEmail.trim(),
        password: directPassword,
      });
      if (signErr || !signData.session?.access_token || !signData.user?.email) {
        console.error('[ksr-sso] direct signInWithPassword failed:', signErr?.message);
        return NextResponse.json({ error: 'รหัสผู้ใช้งาน อีเมล หรือรหัสผ่านไม่ถูกต้อง' }, { status: 401 });
      }
      tokenToUse = signData.session.access_token;
      verifiedEmail = signData.user.email.toLowerCase();
      verifiedMetaName = signData.user.user_metadata?.full_name || '';
      verifiedMetaAvatar = String(signData.user.user_metadata?.avatar_url || '');
    }

    if (!tokenToUse) {
      return NextResponse.json({ error: 'ไม่พบ Token ยืนยันตัวตนจากระบบ All KSR' }, { status: 400 });
    }

    const ksrClient = createClient(ksrUrl, ksrAnon, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${tokenToUse}` } },
    });

    if (!verifiedEmail) {
      const { data: ksrAuth, error: authErr } = await ksrClient.auth.getUser(tokenToUse);
      if (authErr || !ksrAuth?.user?.email) {
        console.error('[ksr-sso] getUser failed:', authErr?.message);
        return NextResponse.json({ error: 'เซสชันจากระบบ All KSR หมดอายุ กรุณาเข้าสู่ระบบใหม่' }, { status: 401 });
      }
      verifiedEmail = ksrAuth.user.email.toLowerCase();
      verifiedMetaName = ksrAuth.user.user_metadata?.full_name || '';
      verifiedMetaAvatar = String(ksrAuth.user.user_metadata?.avatar_url || '');
    }

    const email = verifiedEmail;
    let ksrRole: {
      full_name?: string | null;
      role?: string | null;
      province?: string | null;
      department?: string | null;
      phone?: string | null;
      status?: string | null;
      avatar_url?: string | null;
    } | null = null;

    const firstRoleRes = await ksrClient
      .from('app_user_roles')
      .select('full_name, role, province, department, phone, status, avatar_url')
      .ilike('email', email)
      .maybeSingle();

    if (firstRoleRes.error && /avatar_url/i.test(firstRoleRes.error.message || '')) {
      const retryRes = await ksrClient
        .from('app_user_roles')
        .select('full_name, role, province, department, phone, status')
        .ilike('email', email)
        .maybeSingle();
      ksrRole = retryRes.data;
    } else {
      ksrRole = firstRoleRes.data;
    }

    if (ksrRole?.status === 'suspended' || ksrRole?.status === 'unregistered') {
      return NextResponse.json({ error: 'บัญชีของท่านในระบบ All KSR ยังไม่อนุมัติหรือถูกระงับ' }, { status: 403 });
    }

    const SUPER_ADMIN_EMAILS = new Set(['rlpd888rlpd@gmail.com', 'admin@rlpd.go.th']);
    const isSuperAdmin =
      ksrRole?.role === 'admin' || SUPER_ADMIN_EMAILS.has(email);
    const department = ksrRole?.department || null;
    const isSupportGroup = String(department || '').includes('กลุ่มงานสนับสนุนศูนย์');
    const isProvincial =
      !isSuperAdmin && (ksrRole?.role === 'provincial_officer' || Boolean(ksrRole?.province && !department));

    const umdRole = isProvincial ? 'subadmin' : 'admin';
    const canManageRegistry = isSuperAdmin || isSupportGroup;

    const umdAdmin = getSupabaseAdmin();
    const { data: existingProf } = await umdAdmin
      .from('app_user_profiles')
      .select('id, unit_code')
      .ilike('email', email)
      .maybeSingle();

    let umdUserId = existingProf?.id;
    if (!umdUserId) {
      const { data: linkOnly, error: genUserErr } = await umdAdmin.auth.admin.createUser({
        email,
        email_confirm: true,
      });
      if (!genUserErr && linkOnly?.user) {
        umdUserId = linkOnly.user.id;
      } else {
        // กรณีมีใน auth.users อยู่แล้วในฐานข้อมูลอบรมที่ใช้ร่วมกัน
        const { data: listData } = await umdAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
        const matched = listData?.users?.find((u) => u.email?.toLowerCase() === email);
        if (!matched) throw new Error(genUserErr?.message || 'ไม่สามารถเชื่อมบัญชีเข้าสู่ระบบได้');
        umdUserId = matched.id;
      }
    }

    const unitCode =
      existingProf?.unit_code ||
      `KSR-${umdUserId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;

    await umdAdmin.from('app_user_profiles').upsert(
      [
        {
          id: umdUserId,
          unit_code: unitCode,
          email,
          role: umdRole,
          status: 'เปิด',
          name: ksrRole?.full_name || verifiedMetaName || email.split('@')[0],
          province: isProvincial ? ksrRole?.province || null : ksrRole?.province || 'กรุงเทพมหานคร',
          phone: ksrRole?.phone || null,
          avatar_url: ksrRole?.avatar_url || verifiedMetaAvatar || null,
          central_group: department,
          can_manage_registry: canManageRegistry,
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'id' }
    );

    const { data: magic, error: linkErr } = await umdAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });

    if (linkErr || !magic?.properties?.hashed_token) {
      throw new Error(linkErr?.message || 'สร้างเซสชัน SSO ไม่สำเร็จ');
    }

    return NextResponse.json({
      ok: true,
      tokenHash: magic.properties.hashed_token,
      canManageRegistry,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'เชื่อมต่อสิทธิ์ไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
