import { NextRequest, NextResponse } from 'next/server';
import {
  findLinkedProfile,
  provisionSingleCenterAccount,
  resetCenterAccountPassword,
  syncCenterProfileInfo,
} from '@/lib/centerAccountProvisioner';
import { canAccessProvince, requireRegistryStaff } from '@/lib/serverAuthGuard';
import { isSuperAdminProfile } from '@/types/domain';
import { isTerminatedCenterRecord } from '@/config/centerStandards';
import { recordRegistryAudit } from '@/lib/registryAudit';

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRegistryStaff(req);
    if ('response' in auth) return auth.response;
    const { admin, profile } = auth;

    const body = (await req.json()) as {
      centerId?: string;
      action?: 'provision' | 'toggle_status' | 'reset_password' | 'sync_profile';
      status?: 'เปิด' | 'ปิด';
    };
    if (!body.centerId) {
      return NextResponse.json({ error: 'ไม่พบรหัสศูนย์' }, { status: 400 });
    }

    const { data: center } = await admin
      .from('mediation_centers')
      .select('id, center_code, name, center_type_current, province, district, subdistrict, phone, legacy_rowkey, status, termination_order_no')
      .eq('id', body.centerId)
      .single();

    if (!center) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลศูนย์ในทะเบียน' }, { status: 404 });
    }

    if (!canAccessProvince(profile, center.province)) {
      return NextResponse.json({ error: 'สามารถจัดการได้เฉพาะศูนย์ในจังหวัดของตนเองเท่านั้น' }, { status: 403 });
    }

    if (isTerminatedCenterRecord(center) && !isSuperAdminProfile(profile as any)) {
      return NextResponse.json(
        { error: 'ศูนย์นี้มีคำสั่งยุติแล้ว ปิดการจัดการบัญชีถาวร (เฉพาะผู้ดูแลระบบสูงสุดเท่านั้น)' },
        { status: 403 }
      );
    }

    if (body.action === 'toggle_status' && body.status) {
      const existing = await findLinkedProfile(admin, center);
      if (!existing) {
        return NextResponse.json({ error: 'ไม่พบบัญชีของศูนย์นี้' }, { status: 404 });
      }
      const { error: updErr } = await admin
        .from('app_user_profiles')
        .update({ status: body.status, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (updErr) throw updErr;
      await recordRegistryAudit(admin, profile, {
        action: 'account_toggle_status',
        entityType: 'account',
        entityId: existing.id,
        centerId: center.id,
        centerCode: center.center_code,
        province: center.province,
        summary: `ปรับสถานะบัญชีศูนย์ (${existing.unit_code}) เป็น "${body.status}"`,
        metadata: { unit_code: existing.unit_code, status: body.status },
      });
      return NextResponse.json({ ok: true, status: body.status });
    }

    if (body.action === 'reset_password') {
      const account = await resetCenterAccountPassword(admin, center);
      await recordRegistryAudit(admin, profile, {
        action: 'account_reset_password',
        entityType: 'account',
        entityId: account.id,
        centerId: center.id,
        centerCode: center.center_code,
        province: center.province,
        summary: `ออกรหัสผ่านใหม่ให้บัญชีศูนย์ (${account.unit_code})`,
        metadata: { unit_code: account.unit_code },
      });
      return NextResponse.json({ ok: true, account });
    }

    if (body.action === 'sync_profile') {
      await syncCenterProfileInfo(admin, center);
      return NextResponse.json({ ok: true });
    }

    const res = await provisionSingleCenterAccount(admin, center);
    if (!res.alreadyExists) {
      await recordRegistryAudit(admin, profile, {
        action: 'account_provision',
        entityType: 'account',
        entityId: res.account.id,
        centerId: center.id,
        centerCode: center.center_code,
        province: center.province,
        summary: `สร้างบัญชีศูนย์ในระบบ (${res.account.unit_code})`,
        metadata: { unit_code: res.account.unit_code },
      });
    }
    return NextResponse.json({ ok: true, ...res });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
