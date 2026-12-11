'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Save, Loader2, AlertCircle, Upload, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import { COMMITTEE_ROLE_OPTIONS } from '@/config/centerStandards';
import { THAI_PROVINCES } from '@/config/provinces';
import type { CenterCommittee, MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';

interface CommitteeFormModalProps {
  open: boolean;
  onClose: () => void;
  center: MasterCenter;
  editing: CenterCommittee | null;
  activeQuotaCount?: number;
  isAdmin?: boolean;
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
  isAdmin = false,
  onSave,
  onVerify,
  onDelete,
}: CommitteeFormModalProps) {
  const [form, setForm] = useState<Partial<CenterCommittee>>({});
  const [isEditMode, setIsEditMode] = useState(!editing);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [geoRows, setGeoRows] = useState<Array<{ district: string; subdistrict: string; postcode: string }>>([]);
  const [mediatorCheck, setMediatorCheck] = useState<'idle' | 'checking' | 'found' | 'not_found'>('idle');
  const [ocrLoading, setOcrLoading] = useState(false);

  useEffect(() => {
    if (open) setIsEditMode(!editing);
  }, [open, editing]);

  useEffect(() => {
    if (!open || !form.province) {
      setGeoRows([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/staff-centers/geo-options?province=${encodeURIComponent(form.province)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && Array.isArray(d.rows)) setGeoRows(d.rows);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [open, form.province]);

  const districtOptions = useMemo(() => {
    const set = new Set(geoRows.map((r) => r.district).filter(Boolean));
    if (form.district && !set.has(form.district)) set.add(form.district);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [geoRows, form.district]);

  const subdistrictOptions = useMemo(() => {
    const filtered = form.district ? geoRows.filter((r) => r.district === form.district) : geoRows;
    const set = new Set(filtered.map((r) => r.subdistrict).filter(Boolean));
    if (form.subdistrict && !set.has(form.subdistrict)) set.add(form.subdistrict);
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [geoRows, form.district, form.subdistrict]);

  const postcodeOptions = useMemo(() => {
    const filtered = geoRows.filter(
      (r) => (!form.district || r.district === form.district) && (!form.subdistrict || r.subdistrict === form.subdistrict)
    );
    const set = new Set(filtered.map((r) => r.postcode).filter(Boolean));
    if (form.postcode && !set.has(form.postcode)) set.add(form.postcode);
    return Array.from(set).sort();
  }, [geoRows, form.district, form.subdistrict, form.postcode]);

  const handleTrainedMediatorChange = async (checked: boolean) => {
    setForm((p) => ({ ...p, is_trained_mediator: checked }));
    if (!checked) {
      setMediatorCheck('idle');
      return;
    }
    setMediatorCheck('checking');
    try {
      const qs = new URLSearchParams({
        citizen_id: form.citizen_id || '',
        first_name: form.first_name || '',
        last_name: form.last_name || '',
      });
      const res = await fetch(`/api/staff-centers/check-mediator?${qs.toString()}`);
      const data = await res.json();
      if (data.found) {
        setMediatorCheck('found');
        setForm((p) => ({
          ...p,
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
  };

  const handleCertUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setErrorMsg('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/ai/ocr-certificate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileBase64: base64, mimeType: file.type }),
      });
      const json = await res.json();
      if (!res.ok || !json.data) {
        setErrorMsg(json.error || 'ไม่สามารถอ่านข้อมูลจากวุฒิบัตรได้');
        return;
      }
      setForm((p) => ({
        ...p,
        training_batch: json.data.training_batch || p.training_batch || '',
        certificate_no: json.data.certificate_no || p.certificate_no || '',
        training_organizer: json.data.unit_training || p.training_organizer || '',
      }));
    } catch {
      setErrorMsg('เกิดข้อผิดพลาดในการสแกนวุฒิบัตร');
    } finally {
      setOcrLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    if (editing) {
      setForm({ ...editing });
    } else {
      setForm({
        center_id: center.id,
        legacy_center_key: center.legacy_rowkey,
        province: center.province,
        district: center.district,
        subdistrict: center.subdistrict,
        title: 'นาย',
        first_name: '',
        last_name: '',
        citizen_id: '',
        phone: '',
        email: '',
        ethnicity: 'ไทย',
        nationality: 'ไทย',
        address_no: '',
        moo: '',
        road_soi: '',
        postcode: center.postcode || '',
        social_position: '',
        committee_role: 'คณะทำงาน',
        term_status: 'active',
        is_establishment_applicant: false,
        is_trained_mediator: false,
        is_trained_center_committee: false,
        is_competent: true,
        has_no_imprisonment: true,
        training_batch: '',
        certificate_no: '',
        order_no: center.order_no || '',
        order_year: center.order_year || '',
        extension_order_no: '',
        extension_order_year: '',
      });
    }
  }, [open, editing, center]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    try {
      const valRes = await fetch('/api/staff-centers/validate-committee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          centerId: center.id,
          legacyCenterKey: center.legacy_rowkey,
          editingId: editing?.id,
          committeeRole: form.committee_role,
          termStatus: form.term_status,
          citizenId: form.citizen_id,
        }),
      });
      const valJson = await valRes.json();
      if (!valRes.ok) {
        setErrorMsg(valJson.error || 'ข้อมูลไม่ผ่านเกณฑ์การตรวจสอบ');
        return;
      }

      const cleanCid = (form.citizen_id || '').replace(/\D/g, '');
      const cleanPhone = (form.phone || '').replace(/\D/g, '');
      await onSave(
        {
          ...form,
          citizen_id: cleanCid || null,
          phone: cleanPhone || null,
        },
        editing?.id
      );
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editing ? 'แก้ไขข้อมูลคณะทำงาน' : 'เพิ่มคณะทำงานประจำศูนย์'}
      subtitle={`${center.name} • โควตาปัจจุบัน ${activeQuotaCount} / 15 คน (ไม่นับรวมที่ปรึกษา)`}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <fieldset disabled={!isEditMode} className="space-y-4 disabled:opacity-90">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="cm-title" className="block text-sm font-semibold text-slate-800">คำนำหน้า</label>
            <input id="cm-title" value={form.title || ''} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-fn" className="block text-sm font-semibold text-slate-800">ชื่อ <span className="text-red-600">*</span></label>
            <input id="cm-fn" required value={form.first_name || ''} onChange={(e) => setForm((p) => ({ ...p, first_name: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-ln" className="block text-sm font-semibold text-slate-800">นามสกุล <span className="text-red-600">*</span></label>
            <input id="cm-ln" required value={form.last_name || ''} onChange={(e) => setForm((p) => ({ ...p, last_name: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="cm-cid" className="block text-sm font-semibold text-slate-800">เลขประจำตัวประชาชน 13 หลัก</label>
            <input
              id="cm-cid"
              required
              inputMode="numeric"
              maxLength={13}
              placeholder="ตัวเลข 13 หลัก"
              value={form.citizen_id || ''}
              onChange={(e) => setForm((p) => ({ ...p, citizen_id: e.target.value.replace(/\D/g, '') }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-ph" className="block text-sm font-semibold text-slate-800">เบอร์โทรศัพท์มือถือ (10 หลัก)</label>
            <input
              id="cm-ph"
              required
              type="tel"
              maxLength={10}
              pattern="0[0-9]{9}"
              placeholder="เช่น 0812345678"
              inputMode="tel"
              value={form.phone || ''}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="cm-role" className="block text-sm font-semibold text-slate-800">ตำแหน่งในคณะทำงาน</label>
            <select id="cm-role" value={form.committee_role || 'คณะทำงาน'} onChange={(e) => setForm((p) => ({ ...p, committee_role: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base">
              {COMMITTEE_ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
              {form.committee_role && !COMMITTEE_ROLE_OPTIONS.includes(form.committee_role as any) && (
                <option value={form.committee_role}>{form.committee_role}</option>
              )}
            </select>
            <p className="text-[11px] text-slate-500">4 ตำแหน่งหลัก (ประธาน/รอง/เหรัญญิก/เลขาฯ) เป็นได้เพียงศูนย์เดียว</p>
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-term" className="block text-sm font-semibold text-slate-800">สถานะวาระ</label>
            <select id="cm-term" value={form.term_status || 'active'} onChange={(e) => setForm((p) => ({ ...p, term_status: e.target.value }))} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base">
              <option value="active">ดำรงตำแหน่งอยู่</option>
              <option value="expired">หมดวาระ / พ้นตำแหน่ง</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="cm-eth" className="block text-xs font-semibold text-slate-800">เชื้อชาติ</label>
            <input id="cm-eth" required value={form.ethnicity || ''} onChange={(e) => setForm((p) => ({ ...p, ethnicity: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-nat" className="block text-xs font-semibold text-slate-800">สัญชาติ</label>
            <input id="cm-nat" required value={form.nationality || ''} onChange={(e) => setForm((p) => ({ ...p, nationality: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-email" className="block text-xs font-semibold text-slate-800">อีเมล</label>
            <input id="cm-email" required type="email" value={form.email || ''} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input aria-label="ที่อยู่เลขที่" required placeholder="ที่อยู่เลขที่" value={form.address_no || ''} onChange={(e) => setForm((p) => ({ ...p, address_no: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input aria-label="หมู่ที่" required placeholder="หมู่ที่" value={form.moo || ''} onChange={(e) => setForm((p) => ({ ...p, moo: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input aria-label="ตรอก/ซอย/ถนน" required placeholder="ตรอก/ซอย/ถนน" value={form.road_soi || ''} onChange={(e) => setForm((p) => ({ ...p, road_soi: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <select
            aria-label="จังหวัด"
            required
            value={form.province || ''}
            onChange={(e) => setForm((p) => ({ ...p, province: e.target.value, district: '', subdistrict: '', postcode: '' }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">-- เลือกจังหวัด --</option>
            {THAI_PROVINCES.map((prov) => <option key={prov} value={prov}>{prov}</option>)}
          </select>
          <select
            aria-label="อำเภอ/เขต"
            value={form.district || ''}
            disabled={!form.province}
            onChange={(e) => setForm((p) => ({ ...p, district: e.target.value, subdistrict: '', postcode: '' }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
          >
            <option value="">-- อำเภอ/เขต --</option>
            {districtOptions.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <select
            aria-label="ตำบล/แขวง"
            value={form.subdistrict || ''}
            disabled={!form.district}
            onChange={(e) => {
              const sub = e.target.value;
              const match = geoRows.find((r) => r.district === form.district && r.subdistrict === sub);
              setForm((p) => ({ ...p, subdistrict: sub, postcode: match?.postcode || p.postcode || '' }));
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
          >
            <option value="">-- ตำบล/แขวง --</option>
            {subdistrictOptions.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select
            aria-label="รหัสไปรษณีย์"
            value={form.postcode || ''}
            disabled={!form.subdistrict}
            onChange={(e) => setForm((p) => ({ ...p, postcode: e.target.value }))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
          >
            <option value="">-- รหัสไปรษณีย์ --</option>
            {postcodeOptions.map((pc) => <option key={pc} value={pc}>{pc}</option>)}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="cm-soc" className="block text-xs font-semibold text-slate-800">ตำแหน่งทางสังคม (เช่น กำนัน ผู้ใหญ่บ้าน)</label>
          <input id="cm-soc" value={form.social_position || ''} onChange={(e) => setForm((p) => ({ ...p, social_position: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
          <label className="flex items-center gap-2.5 font-medium text-slate-800">
            <input type="checkbox" checked={Boolean(form.is_trained_mediator)} onChange={(e) => handleTrainedMediatorChange(e.target.checked)} className="h-4 w-4 rounded" />
            <span>ผ่านการอบรมผู้ไกล่เกลี่ยตาม พ.ร.บ. การไกล่เกลี่ยข้อพิพาท พ.ศ. 2562</span>
          </label>
          {form.is_trained_mediator && mediatorCheck === 'checking' && (
            <p className="flex items-center gap-1.5 pl-6 text-xs text-blue-700"><Loader2 className="h-3.5 w-3.5 animate-spin" />กำลังตรวจสอบจากฐานข้อมูลผู้ไกล่เกลี่ย...</p>
          )}
          {form.is_trained_mediator && mediatorCheck === 'found' && (
            <p className="flex items-center gap-1.5 pl-6 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />พบข้อมูลในฐานข้อมูลผู้ไกล่เกลี่ย (ดึงข้อมูลอัตโนมัติแล้ว)</p>
          )}
          {form.is_trained_mediator && mediatorCheck === 'not_found' && (
            <div className="ml-6 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p className="font-semibold">ไม่พบรายชื่อในฐานข้อมูลผู้ไกล่เกลี่ย กรุณาแนบรูปวุฒิบัตรเพื่ออ่านข้อมูลอัตโนมัติ (OCR)</p>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 font-bold text-amber-900 hover:bg-amber-100">
                {ocrLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                <span>{ocrLoading ? 'กำลังสแกนวุฒิบัตร...' : 'แนบรูปวุฒิบัตร / PDF'}</span>
                <input type="file" accept="image/*,application/pdf" onChange={handleCertUpload} className="hidden" disabled={ocrLoading} />
              </label>
            </div>
          )}
          <label className="flex items-center gap-2.5 font-medium text-slate-800"><input type="checkbox" checked={Boolean(form.is_trained_center_committee)} onChange={(e) => setForm((p) => ({ ...p, is_trained_center_committee: e.target.checked }))} className="h-4 w-4 rounded" /><span>ผ่านการอบรมคณะทำงานบริหารศูนย์ฯ</span></label>
          <label className="flex items-center gap-2.5 font-medium text-slate-800"><input type="checkbox" checked={form.is_competent !== false} onChange={(e) => setForm((p) => ({ ...p, is_competent: e.target.checked }))} className="h-4 w-4 rounded" /><span>ไม่เป็นคนไร้ความสามารถ / เสมือนไร้ความสามารถ / วิกลจริต</span></label>
          <label className="flex items-center gap-2.5 font-medium text-slate-800"><input type="checkbox" checked={form.has_no_imprisonment !== false} onChange={(e) => setForm((p) => ({ ...p, has_no_imprisonment: e.target.checked }))} className="h-4 w-4 rounded" /><span>ไม่เคยรับโทษจำคุกโดยคำพิพากษาถึงที่สุดให้จำคุก</span></label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input aria-label="รุ่นที่อบรม" placeholder="รุ่นที่อบรม" value={form.training_batch || ''} onChange={(e) => setForm((p) => ({ ...p, training_batch: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          <input aria-label="เลขวุฒิบัตร" placeholder="เลขที่วุฒิบัตร" value={form.certificate_no || ''} onChange={(e) => setForm((p) => ({ ...p, certificate_no: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          <input aria-label="ผู้จัดอบรม" placeholder="ผู้จัดอบรม" value={form.training_organizer || ''} onChange={(e) => setForm((p) => ({ ...p, training_organizer: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <input aria-label="เลขคำสั่งแต่งตั้ง" placeholder="เลขคำสั่งแต่งตั้ง" value={form.order_no || ''} onChange={(e) => setForm((p) => ({ ...p, order_no: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          <input aria-label="ปีคำสั่ง" placeholder="ปีคำสั่ง พ.ศ." value={form.order_year || ''} onChange={(e) => setForm((p) => ({ ...p, order_year: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
        </div>
        </fieldset>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-end">
          {editing ? (
            <>
              {isEditMode && isAdmin && onDelete && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onDelete(editing.id);
                      onClose();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 sm:mr-auto"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>ลบ</span>
                </button>
              )}
              {onVerify && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setSaving(true);
                    try {
                      await onVerify(editing.id);
                      onClose();
                    } finally {
                      setSaving(false);
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>ผ่าน</span>
                </button>
              )}
              {!isEditMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditMode(true)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3 text-sm font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>แก้ไข</span>
                  </button>
                  <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">
                    ปิด
                  </button>
                </>
              ) : (
                <>
                  <button type="submit" disabled={saving} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                    <span>บันทึก</span>
                  </button>
                  <button type="button" onClick={() => setIsEditMode(false)} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">
                    ยกเลิก
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">ยกเลิก</button>
              <button type="submit" disabled={saving} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                <span>บันทึกข้อมูลคณะทำงาน</span>
              </button>
            </>
          )}
        </div>
      </form>
    </ModalDialog>
  );
}
