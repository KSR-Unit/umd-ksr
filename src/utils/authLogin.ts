import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { isTrainingEnv } from '@/utils/env';

export async function performUmdSignIn(
  identifier: string,
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const rawId = identifier.trim();
  const isTraining = isTrainingEnv();
  let loginEmail = '';

  const res = await fetch('/api/auth/resolve-user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: rawId }),
  });

  if (res.ok) {
    const resolved = await res.json();
    if (resolved.status === 'ปิด') {
      return { ok: false, error: 'บัญชีของคุณถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' };
    }
    loginEmail = resolved.email;
  } else if (isTraining && process.env.NODE_ENV === 'development' && res.status === 500 && rawId.includes('@')) {
    // Verify the profile before establishing a session in the application's client.
    const trainingAuth = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    );
    const { data, error } = await trainingAuth.auth.signInWithPassword({ email: rawId, password });
    if (error || !data.session) {
      return { ok: false, error: 'เข้าสู่บัญชี Training ไม่สำเร็จ กรุณาตรวจสอบอีเมลและรหัสผ่านของบัญชีที่เปิดใช้งานใน Training แล้ว' };
    }
    const { data: profile } = await trainingAuth.from('app_user_profiles')
      .select('status').eq('id', data.session.user.id).maybeSingle();
    if (!profile || profile.status === 'ปิด') {
      return { ok: false, error: 'ไม่พบโปรไฟล์ Training ที่เปิดใช้งานสำหรับบัญชีนี้' };
    }
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
    if (sessionError) return { ok: false, error: 'เริ่มเซสชัน Training ไม่สำเร็จ กรุณาลองอีกครั้ง' };
    return { ok: true };
  } else if (isTraining) {
    const syncRes = await fetch('/api/auth/training-sync-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: rawId, password }),
    });
    const syncJson = await syncRes.json();
    if (!syncRes.ok) {
      return { ok: false, error: syncJson.error || 'ไม่พบรหัสผู้ใช้งาน หรือรหัสผ่านไม่ถูกต้อง' };
    }
    loginEmail = syncJson.email;
  } else if (rawId.includes('@')) {
    const ksrRes = await fetch('/api/auth/ksr-sso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: rawId, password }),
    });
    const ksrJson = await ksrRes.json();
    if (ksrRes.ok && ksrJson.tokenHash) {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: ksrJson.tokenHash,
        type: 'email',
      });
      if (!otpErr) return { ok: true };
    }
    return { ok: false, error: ksrJson.error || 'รหัสผู้ใช้งาน อีเมล หรือรหัสผ่านไม่ถูกต้อง' };
  } else {
    const resolved = await res.json();
    return { ok: false, error: resolved.error || 'ไม่พบรหัสผู้ใช้งานนี้ในระบบ' };
  }

  let { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password });
  if (error && isTraining) {
    const syncRes = await fetch('/api/auth/training-sync-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: rawId, password }),
    });
    if (syncRes.ok) {
      const retry = await supabase.auth.signInWithPassword({ email: loginEmail, password });
      error = retry.error;
    }
  }

  if (error && rawId.includes('@')) {
    const ksrRes = await fetch('/api/auth/ksr-sso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: rawId, password }),
    });
    const ksrJson = await ksrRes.json();
    if (ksrRes.ok && ksrJson.tokenHash) {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        token_hash: ksrJson.tokenHash,
        type: 'email',
      });
      if (!otpErr) return { ok: true };
    }
  }

  if (error) return { ok: false, error: 'รหัสผู้ใช้งาน อีเมล หรือรหัสผ่านไม่ถูกต้อง' };
  return { ok: true };
}
