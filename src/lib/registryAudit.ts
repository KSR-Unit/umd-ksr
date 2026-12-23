import type { SupabaseClient } from '@supabase/supabase-js';
import type { CallerProfile } from '@/lib/serverAuthGuard';

export interface AuditEntryInput {
  action: string;
  entityType: 'center' | 'committee' | 'assessment' | 'settings' | 'account';
  entityId?: string | null;
  centerId?: string | null;
  centerCode?: string | null;
  province?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}

export async function recordRegistryAudit(
  admin: SupabaseClient,
  actor: Pick<CallerProfile, 'id' | 'unit_code' | 'email' | 'role'> & { name?: string | null },
  entry: AuditEntryInput
) {
  try {
    await admin.from('app_registry_audit_logs').insert([
      {
        actor_id: actor.id,
        actor_name: actor.name || actor.unit_code || actor.email,
        actor_role: actor.role,
        action: entry.action,
        entity_type: entry.entityType,
        entity_id: entry.entityId || null,
        center_id: entry.centerId || null,
        center_code: entry.centerCode || null,
        province: entry.province || null,
        summary: entry.summary,
        metadata: entry.metadata || {},
      },
    ]);
  } catch {
    // ไม่ให้การบันทึกประวัติขัดขวางการทำงานหลัก
  }
}
