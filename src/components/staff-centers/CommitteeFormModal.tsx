'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Save, Loader2, AlertCircle, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { COMMITTEE_ROLE_OPTIONS } from '@/config/centerStandards';
import { THAI_PROVINCES } from '@/config/provinces';
import type { CenterCommittee, MasterCenter } from '@/types/staffCenters';
import { isValidThaiCitizenId } from '@/utils/thaiValidators';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { CommitteeTrainingSection } from './CommitteeTrainingSection';
import { CommitteeOptionalDetails } from './CommitteeOptionalDetails';

interface CommitteeFormModalProps {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  editing: CenterCommittee | null;
  activeQuotaCount?: number;
  maxQuota?: number;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  isCenterRegistered?: boolean;
  isCenterTerminated?: boolean;
  userId?: string;
  onSave: (payload: Partial<CenterCommittee>, id?: string) => Promise<void>;
  onVerify?: (id: string) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function CommitteeFormModal({
  open,
  onClose,
  center,
  editing,
  activeQuotaCount = 0,
  maxQuota = 15,
  isAdmin = false,
  isSuperAdmin = false,
  isCenterRegistered = false,
  isCenterTerminated = false,
  userId = '',
  onSave,
  onVerify,
  onDelete,
}: CommitteeFormModalProps) {
  const [form, setForm] = useState<Partial<CenterCommittee>>({});
  const [isEditMode, setIsEditMode] = useState(!editing);
  const [maskedCid, setMaskedCid] = useState('');
  const [cidRevealed, setCidRevealed] = useState(false);
  const [cidLoading, setCidLoading] = useState(false);
  const [initialValidCid, setInitialValidCid] = useState(false);
  const [unlockCidEdit, setUnlockCidEdit] = useState(false);
  const [unlockRegisteredRole, setUnlockRegisteredRole] = useState(false);
  const [unlockTraining, setUnlockTraining] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [geoRows, setGeoRows] = useState<Array<{ district: string; subdistrict: string; postcode: string }>>([]);
  const [mediatorCheck, setMediatorCheck] = useState<'idle' | 'checking' | 'found' | 'not_found'>('idle');
  const patchForm = useCallback((patch: Partial<CenterCommittee>) => setForm((p) => ({ ...p, ...patch })), []);

  const fetchCommitteeCid = useCallback(async (memberId: string, reveal: boolean) => {
    setCidLoading(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch(
        `/api/staff-centers/committee-detail?id=${encodeURIComponent(memberId)}${reveal ? '&reveal=1' : ''}`,
        { headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` } }
      );
      if (!res.ok) return;
      const d = await res.json();
      setMaskedCid(d.masked_citizen_id || '');
      if (reveal) {
        const clean = String(d.citizen_id || '').replace(/\D/g, '');
        setCidRevealed(true);
        setInitialValidCid(isValidThaiCitizenId(clean));
        setForm((p) => ({ ...p, citizen_id: d.citizen_id || '' }));
      }
    } finally {
      setCidLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setIsEditMode(!editing);
    setMaskedCid('');
    setCidRevealed(!editing);
    setInitialValidCid(false);
    setUnlockCidEdit(false);
    setUnlockRegisteredRole(false);
    setUnlockTraining(false);
    setErrorMsg('');
    setMediatorCheck('idle');
    if (editing) {
      setForm({ ...editing, citizen_id: '' });
      fetchCommitteeCid(editing.id, false);
    } else {
      setForm({
        center_id: center.id, legacy_center_key: center.legacy_rowkey,
        province: center.province, district: center.district, subdistrict: center.subdistrict, postcode: center.postcode || '',
        title: 'นาย', first_name: '', last_name: '', citizen_id: '', phone: '', email: '',
        ethnicity: 'ไทย', nationality: 'ไทย', address_no: '', moo: '', road_soi: '', social_position: '',
        committee_role: 'คณะทำงาน', term_status: 'active',
        is_establishment_applicant: false, is_trained_mediator: false, is_trained_center_committee: false,
        is_competent: true, has_no_imprisonment: true,
        training_batch: '', certificate_no: '', training_organizer: '',
        order_no: center.order_no || '', order_year: center.order_year || '',
      });
    }
  }, [open, editing, center]);

  useEffect(() => {
    if (!open || !form.province) { setGeoRows([]); return; }
    let cancelled = false;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      fetch(`/api/staff-centers/geo-options?province=${encodeURIComponent(form.province || '')}`, {
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (!cancelled && d && Array.isArray(d.rows)) setGeoRows(d.rows); })
        .catch(() => {});
    });
    return () => { cancelled = true; };
  }, [open, form.province]);

  const districtOptions = useMemo(() => {
    const s = new Set(geoRows.map((r) => r.district).filter(Boolean));
    if (form.district) s.add(form.district);
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'th'));
  }, [geoRows, form.district]);

  const subdistrictOptions = useMemo(() => {
    const filtered = form.district ? geoRows.filter((r) => r.district === form.district) : geoRows;
    const s = new Set(filtered.map((r) => r.subdistrict).filter(Boolean));
    if (form.subdistrict) s.add(form.subdistrict);
    return Array.from(s).sort((a, b) => a.localeCompare(b, 'th'));
  }, [geoRows, form.district, form.subdistrict]);

  const postcodeOptions = useMemo(() => {
    const filtered = geoRows.filter((r) => (!form.district || r.district === form.district) && (!form.subdistrict || r.subdistrict === form.subdistrict));
    const s = new Set(filtered.map((r) => r.postcode).filter(Boolean));
    if (form.postcode) s.add(form.postcode);
    return Array.from(s).sort();
  }, [geoRows, form.district, form.subdistrict, form.postcode]);

  const lookupPersonRecord = useCallback(async (cid: string, fn: string, ln: string) => {
    setMediatorCheck('checking');
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      const qs = new URLSearchParams({ citizen_id: cid, first_name: fn, last_name: ln });
      const res = await fetch(`/api/staff-centers/check-mediator?${qs.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const data = await res.json();
      if (data.found) {
        setMediatorCheck('found');
        setForm((p) => ({
          ...p,
          title: p.title && p.first_name ? p.title : (data.title || p.title || 'นาย'),
          first_name: p.first_name || data.first_name || '',
          last_name: p.last_name || data.last_name || '',
          phone: p.phone || data.phone || '',
          social_position: p.social_position || data.social_position || '',
          is_trained_mediator: data.is_trained_mediator ?? p.is_trained_mediator,
          is_trained_center_committee: data.is_trained_center_committee ?? p.is_trained_center_committee,
          training_batch: data.training_batch || p.training_batch || '',
          certificate_no: data.certificate_no || p.certificate_no || '',
          training_organizer: data.training_organizer || p.training_organizer || '',
        }));
      } else {
        setMediatorCheck('not_found');
      }
    } catch {
      setMediatorCheck('not_found');
    }
  }, []);

  const handleCitizenIdChange = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 13);
    patchForm({ citizen_id: clean });
    if (!editing && clean.length === 13 && isValidThaiCitizenId(clean)) {
      lookupPersonRecord(clean, form.first_name || '', form.last_name || '');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanCid = (form.citizen_id || '').replace(/\D/g, '');
    if (!cleanCid || !isValidThaiCitizenId(cleanCid)) {
      setErrorMsg('เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามสูตรตรวจสอบกรมการปกครอง');
      return;
    }
    setSaving(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const valRes = await fetch('/api/staff-centers/validate-committee', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sess.session?.access_token || ''}`,
        },
        body: JSON.stringify({
          centerId: center.id, legacyCenterKey: center.legacy_rowkey, editingId: editing?.id,
          committeeRole: form.committee_role, termStatus: form.term_status, citizenId: cleanCid,
        }),
      });
      const valJson = await valRes.json();
      if (!valRes.ok) { setErrorMsg(valJson.error || 'ข้อมูลไม่ผ่านเกณฑ์การตรวจสอบ'); return; }
      const cleanPhone = (form.phone || '').replace(/\D/g, '');
      await onSave({ ...form, last_name: (form.last_name || '').trim(), citizen_id: cleanCid, phone: cleanPhone || null }, editing?.id);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const cidValue = form.citizen_id || '';
  const cidInvalid = cidValue.length === 13 && !isValidThaiCitizenId(cidValue);
  const cidLocked = Boolean(editing) && isEditMode && initialValidCid && !unlockCidEdit;
  const roleTermLocked = Boolean(editing) && isCenterRegistered && !(isSuperAdmin && unlockRegisteredRole);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editing ? 'ตรวจสอบ / แก้ไขข้อมูลคณะทำงาน' : 'เพิ่มคณะทำงานประจำศูนย์'}
      subtitle={`${center.name} • โควตาปัจจุบัน ${activeQuotaCount.toLocaleString('th-TH')} / ${maxQuota.toLocaleString('th-TH')} คน (ไม่นับที่ปรึกษา)`}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {editing && !isEditMode && !cidRevealed && maskedCid && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2 text-xs text-blue-950">
            <span>ระบบซ่อนเลขบัตรประชาชนเพื่อคุ้มครองข้อมูลส่วนบุคคล (PDPA)</span>
            <button
              type="button"
              disabled={cidLoading}
              onClick={() => fetchCommitteeCid(editing.id, true)}
              className="shrink-0 rounded-lg border border-blue-300 bg-white px-2.5 py-1 font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              {cidLoading ? 'กำลังโหลด...' : 'แสดงเลขบัตรเต็ม'}
            </button>
          </div>
        )}

        <fieldset disabled={!isEditMode} className="space-y-4 disabled:opacity-90">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label htmlFor="cm-cid" className="block text-sm font-semibold text-slate-800">เลขประจำตัวประชาชน 13 หลัก <span className="text-red-600">*</span></label>
                {editing && isEditMode && initialValidCid && (
                  <button
                    type="button"
                    onClick={() => setUnlockCidEdit((v) => !v)}
                    className="text-[11px] font-bold text-blue-700 hover:underline"
                  >
                    {unlockCidEdit ? 'ล็อกเลขบัตร' : 'ปลดล็อกแก้เลขบัตร'}
                  </button>
                )}
              </div>
              <input
                id="cm-cid"
                required={isEditMode}
                readOnly={cidLocked}
                inputMode="numeric"
                maxLength={13}
                placeholder={cidLoading ? 'กำลังโหลดเลขบัตร...' : 'กรอก 13 หลักเพื่อดึงข้อมูลอัตโนมัติ'}
                value={!isEditMode && !cidRevealed ? (maskedCid || 'ยังไม่ระบุ') : cidValue}
                onChange={(e) => handleCitizenIdChange(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2.5 text-base ${cidInvalid ? 'border-rose-500 bg-rose-50' : cidLocked ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-600' : 'border-slate-300'}`}
              />
              {cidInvalid && <p className="text-xs font-semibold text-rose-700">เลขบัตรประชาชนไม่ถูกต้องตามสูตรตรวจสอบ</p>}
            </div>
            <div className="space-y-1">
              <label htmlFor="cm-ph" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์มือถือ <span className="text-red-600">*</span></label>
              <input id="cm-ph" required type="tel" maxLength={10} pattern="0[0-9]{9}" placeholder="เช่น 0812345678" inputMode="tel" value={form.phone || ''} onChange={(e) => patchForm({ phone: e.target.value.replace(/\D/g, '') })} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1"><label htmlFor="cm-title" className="block text-sm font-semibold text-slate-800">คำนำหน้า</label><input id="cm-title" value={form.title || ''} onChange={(e) => patchForm({ title: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" /></div>
            <div className="space-y-1"><label htmlFor="cm-fn" className="block text-sm font-semibold text-slate-800">ชื่อ <span className="text-red-600">*</span></label><input id="cm-fn" required value={form.first_name || ''} onChange={(e) => patchForm({ first_name: e.target.value })} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" /></div>
            <div className="space-y-1">
              <label htmlFor="cm-ln" className="block text-sm font-semibold text-slate-800">
                นามสกุล {!(/^(พระ|สามเณร|แม่ชี|เจ้าคุณ)/.test(`${form.title || ''}${form.first_name || ''}`.trim())) && <span className="text-red-600">*</span>}
              </label>
              <input
                id="cm-ln"
                required={!(/^(พระ|สามเณร|แม่ชี|เจ้าคุณ)/.test(`${form.title || ''}${form.first_name || ''}`.trim()))}
                placeholder="เว้นว่างได้กรณีสมณศักดิ์"
                value={form.last_name || ''}
                onChange={(e) => patchForm({ last_name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <label htmlFor="cm-role" className="block text-sm font-semibold text-slate-800">ตำแหน่งในคณะทำงาน</label>
                  {editing && isCenterRegistered && isSuperAdmin && isEditMode && (
                    <button
                      type="button"
                      onClick={() => setUnlockRegisteredRole((v) => !v)}
                      className="text-[11px] font-bold text-blue-700 hover:underline"
                    >
                      {unlockRegisteredRole ? 'ล็อกตำแหน่ง/วาระ' : 'ปลดล็อกแก้ตำแหน่ง/วาระ'}
                    </button>
                  )}
                </div>
                <select id="cm-role" disabled={roleTermLocked} value={form.committee_role || 'คณะทำงาน'} onChange={(e) => patchForm({ committee_role: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600">
                  {COMMITTEE_ROLE_OPTIONS.map((role) => <option key={role} value={role}>{role}</option>)}
                  {form.committee_role && !COMMITTEE_ROLE_OPTIONS.includes(form.committee_role as any) && <option value={form.committee_role}>{form.committee_role}</option>}
                </select>
                <p className="text-[11px] text-slate-500">4 ตำแหน่งหลัก (ประธาน/รอง/เหรัญญิก/เลขาฯ) เป็นได้เพียงศูนย์เดียว</p>
              </div>
              <div className="space-y-1">
                <label htmlFor="cm-term" className="block text-sm font-semibold text-slate-800">สถานะวาระ</label>
                <select id="cm-term" disabled={roleTermLocked} value={form.term_status || 'active'} onChange={(e) => patchForm({ term_status: e.target.value })} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-600">
                  <option value="active">ดำรงตำแหน่งอยู่</option>
                  <option value="expired">หมดวาระ / พ้นตำแหน่ง</option>
                </select>
              </div>
            </div>
            {editing && isCenterRegistered && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                ศูนย์ขึ้นทะเบียนแล้ว การเปลี่ยนตำแหน่งหรือให้พ้นวาระต้องทำผ่านปุ่ม &quot;แก้ไขคณะทำงาน (เข้าคิวรอคำสั่ง)&quot; เพื่อออกคำสั่งนายทะเบียน
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select aria-label="จังหวัด" required value={form.province || ''} onChange={(e) => patchForm({ province: e.target.value, district: '', subdistrict: '', postcode: '' })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base">
              <option value="">-- เลือกจังหวัด --</option>
              {THAI_PROVINCES.map((prov) => <option key={prov} value={prov}>{prov}</option>)}
            </select>
            <select aria-label="อำเภอ/เขต" value={form.district || ''} disabled={!form.province} onChange={(e) => patchForm({ district: e.target.value, subdistrict: '', postcode: '' })} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base disabled:bg-slate-100">
              <option value="">-- อำเภอ/เขต --</option>
              {districtOptions.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select aria-label="ตำบล/แขวง" value={form.subdistrict || ''} disabled={!form.district} onChange={(e) => { const sub = e.target.value; const match = geoRows.find((r) => r.district === form.district && r.subdistrict === sub); patchForm({ subdistrict: sub, postcode: match?.postcode || form.postcode || '' }); }} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base disabled:bg-slate-100">
              <option value="">-- ตำบล/แขวง --</option>
              {subdistrictOptions.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="cm-soc" className="block text-xs font-semibold text-slate-800">ตำแหน่งทางสังคม (เช่น กำนัน ผู้ใหญ่บ้าน สมาชิกสภาท้องถิ่น)</label>
            <input id="cm-soc" value={form.social_position || ''} onChange={(e) => patchForm({ social_position: e.target.value })} className="min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
          </div>

          <CommitteeTrainingSection
            form={form}
            mediatorCheck={mediatorCheck}
            lockVerifiedTraining={mediatorCheck === 'found' && !unlockTraining}
            onUnlockTraining={() => setUnlockTraining(true)}
            onTrainedChange={(checked) => {
              patchForm({ is_trained_mediator: checked });
              if (checked) lookupPersonRecord(form.citizen_id || '', form.first_name || '', form.last_name || '');
              else setMediatorCheck('idle');
            }}
            onChange={patchForm}
            onError={setErrorMsg}
          />

          <CommitteeOptionalDetails
            form={form}
            userId={userId}
            postcodeOptions={postcodeOptions}
            canEditOrderFields={Boolean(isSuperAdmin && isEditMode)}
            onChange={patchForm}
          />
        </fieldset>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-end">
          {editing ? (
            <>
              {onVerify && (!isCenterTerminated || isSuperAdmin) && (
                <button type="button" disabled={saving} onClick={async () => { setSaving(true); try { await onVerify(editing.id); onClose(); } finally { setSaving(false); } }} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" /><span>ยืนยันผ่าน</span>
                </button>
              )}
              {!isEditMode ? (
                <>
                  {(!isCenterTerminated || isSuperAdmin) && (
                    <button
                      type="button"
                      disabled={cidLoading}
                      onClick={async () => {
                        if (!cidRevealed) await fetchCommitteeCid(editing.id, true);
                        setIsEditMode(true);
                      }}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" /><span>{cidLoading ? 'กำลังโหลด...' : 'แก้ไข'}</span>
                    </button>
                  )}
                  <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">ปิด</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => setIsEditMode(false)} className="min-h-11 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">ยกเลิก</button>
                  <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}<span>บันทึก</span></button>
                </>
              )}
              {isEditMode && (isAdmin || !isCenterRegistered) && onDelete && (
                <button
                  type="button"
                  disabled={saving}
                  title="ลบรายชื่อคณะทำงาน"
                  aria-label="ลบรายชื่อคณะทำงาน"
                  onClick={async () => { setSaving(true); try { await onDelete(editing.id); onClose(); } finally { setSaving(false); } }}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={onClose} className="min-h-11 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">ยกเลิก</button>
              <button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}<span>บันทึกคณะทำงาน</span></button>
            </>
          )}
        </div>
      </form>
    </ModalDialog>
  );
}
