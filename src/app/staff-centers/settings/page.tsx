'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Pencil, ShieldAlert, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { canUserManageRegistry, isSuperAdminProfile } from '@/types/domain';
import type { RegistrySettings } from '@/types/staffCenters';
import {
  fetchRegistrySettings,
  getDefaultRegistrySettings,
  saveRegistrySettings,
} from '@/services/registrySettingsService';
import { VenueSettingsPanel } from '@/components/staff-centers/settings/VenueSettingsPanel';
import { QuotaAndGradesPanel } from '@/components/staff-centers/settings/QuotaAndGradesPanel';
import { DomainsSettingsPanel } from '@/components/staff-centers/settings/DomainsSettingsPanel';
import { OfficialDocumentSettingsPanel } from '@/components/staff-centers/settings/OfficialDocumentSettingsPanel';
import { PermissionsAndSyncPanel } from '@/components/staff-centers/settings/PermissionsAndSyncPanel';
import { SuperAdminPolicyPanel } from '@/components/staff-centers/settings/SuperAdminPolicyPanel';
import { RegistryAuditLogPanel } from '@/components/staff-centers/RegistryAuditLogPanel';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';

type SettingsTab = 'venues' | 'quota' | 'domains' | 'documents' | 'permissions' | 'audit' | 'policy';

export default function StaffCentersSettingsPage() {
  const { profile } = useAuth();
  const { toast } = useFeedback();

  const [tab, setTab] = useState<SettingsTab>('venues');
  const [settings, setSettings] = useState<RegistrySettings>(getDefaultRegistrySettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const s = await fetchRegistrySettings(true);
      setSettings(s);
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดการตั้งค่าไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  if (!profile) return null;

  if (!canUserManageRegistry(profile)) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-white p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-600" />
        <h1 className="mt-3 text-lg font-bold text-slate-900">เฉพาะกลุ่มงานสนับสนุนศูนย์ฯ และผู้ดูแลระบบสูงสุด</h1>
        <p className="mt-1 text-sm text-slate-600">การปรับเกณฑ์มาตรฐานและตัวเลือกระบบทะเบียนศูนย์สงวนสิทธิ์ตามโครงสร้างระบบ All KSR</p>
      </div>
    );
  }

  const handleSavePatch = async (patch: Partial<RegistrySettings>) => {
    setSaving(true);
    try {
      const next = await saveRegistrySettings(patch, profile.id);
      setSettings(next);
      setEditMode(false);
      toast('บันทึกการตั้งค่าระบบทะเบียนศูนย์เรียบร้อยแล้ว');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกการตั้งค่าไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ตั้งค่าเกณฑ์มาตรฐาน ผู้ลงนาม และตัวเลือกทะเบียนศูนย์</h1>
        <p className="text-sm text-slate-600">สำหรับกลุ่มงานสนับสนุนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน ปรับตัวเลือก เกณฑ์ และผู้ลงนามประกาศ/คำสั่งได้เองโดยไม่ต้องแก้โค้ด</p>
      </div>

      <div role="tablist" aria-label="หมวดการตั้งค่าระบบทะเบียนศูนย์" className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2">
        {(
          [
            { key: 'venues', label: '1. ประเภทสถานที่ตั้ง' },
            { key: 'quota', label: '2. โควตา & เกณฑ์ตัดเกรด' },
            { key: 'domains', label: '3. ตัวชี้วัดประเมิน' },
            { key: 'documents', label: '4. ผู้ลงนามประกาศ/คำสั่ง & วาระ' },
            { key: 'permissions', label: '5. ผู้มีสิทธิ์จาก All KSR & ซิงค์ชีตเดิม' },
            { key: 'audit', label: '6. ประวัติการแก้ไขระบบ' },
            ...(isSuperAdminProfile(profile)
              ? [{ key: 'policy' as const, label: '7. นโยบายความปลอดภัย (ผู้ดูแลระบบสูงสุด)' }]
              : []),
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => { setTab(t.key); setEditMode(false); }}
            className={`min-h-10 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === t.key ? '!bg-blue-600 !text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <RlpdLoadingIndicator message="กำลังโหลดการตั้งค่าระบบทะเบียนศูนย์..." />
      ) : (
        <>
          {['venues', 'quota', 'domains', 'documents', 'policy'].includes(tab) && (
            <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs ${editMode ? 'border-blue-300 bg-blue-50/70 text-blue-950' : 'border-amber-200 bg-amber-50/70 text-amber-950'}`}>
              <span className="inline-flex items-center gap-2 font-bold">
                {editMode ? <Pencil className="h-4 w-4 text-blue-600" /> : <Lock className="h-4 w-4 text-amber-700" />}
                <span>
                  {editMode
                    ? 'กำลังอยู่ในโหมดแก้ไข กดปุ่มบันทึกเมื่อแก้ไขเสร็จเรียบร้อยแล้ว'
                    : 'อยู่ในโหมดดูข้อมูล ป้องกันการแก้ไขเกณฑ์และตัวเลือกโดยไม่ตั้งใจ'}
                </span>
              </span>
              {!editMode ? (
                <button
                  type="button"
                  onClick={() => setEditMode(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 font-bold text-white shadow-xs hover:bg-blue-700"
                >
                  <Pencil className="h-3.5 w-3.5" /><span>เปิดโหมดแก้ไขการตั้งค่า</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setEditMode(false); setResetKey((k) => k + 1); }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 font-bold text-slate-800 hover:bg-slate-100"
                >
                  <X className="h-3.5 w-3.5" /><span>ยกเลิกและล็อกกลับ</span>
                </button>
              )}
            </div>
          )}

          {tab === 'venues' && (
            <VenueSettingsPanel
              key={`venues-${resetKey}`}
              categories={settings.venue_categories}
              readOnly={!editMode}
              saving={saving}
              onSave={(venue_categories) => handleSavePatch({ venue_categories })}
            />
          )}
          {tab === 'quota' && (
            <QuotaAndGradesPanel
              key={`quota-${resetKey}`}
              initialQuota={settings.committee_quota}
              initialThreshold={settings.pass_threshold}
              initialTiers={settings.grade_tiers}
              readOnly={!editMode}
              saving={saving}
              onSave={handleSavePatch}
            />
          )}
          {tab === 'domains' && (
            <DomainsSettingsPanel
              key={`domains-${resetKey}`}
              initialEstDomains={settings.establishment_domains}
              initialAnnDomains={settings.annual_domains}
              readOnly={!editMode}
              saving={saving}
              onSave={handleSavePatch}
            />
          )}
          {tab === 'documents' && (
            <OfficialDocumentSettingsPanel
              key={`documents-${resetKey}`}
              initialName={settings.registrar_name}
              initialPos1={settings.registrar_position_1}
              initialPos2={settings.registrar_position_2}
              initialTermYears={settings.default_term_years}
              readOnly={!editMode}
              saving={saving}
              onSave={handleSavePatch}
            />
          )}
          {tab === 'permissions' && <PermissionsAndSyncPanel />}
          {tab === 'audit' && <RegistryAuditLogPanel />}
          {tab === 'policy' && isSuperAdminProfile(profile) && (
            <SuperAdminPolicyPanel
              key={`policy-${resetKey}`}
              initialTtlMinutes={settings.verify_link_ttl_minutes}
              initialLockPast={settings.lock_past_assessments}
              readOnly={!editMode}
              saving={saving}
              onSave={handleSavePatch}
            />
          )}
        </>
      )}
    </div>
  );
}
