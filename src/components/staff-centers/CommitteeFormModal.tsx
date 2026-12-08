'use client';

import React, { useEffect, useState } from 'react';
import { Save, Loader2, AlertCircle } from 'lucide-react';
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
  onSave: (payload: Partial<CenterCommittee>, id?: string) => Promise<void>;
}

export function CommitteeFormModal({
  open,
  onClose,
  center,
  editing,
  activeQuotaCount = 0,
  onSave,
}: CommitteeFormModalProps) {
  const [form, setForm] = useState<Partial<CenterCommittee>>({});
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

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
            <input id="cm-eth" value={form.ethnicity || ''} onChange={(e) => setForm((p) => ({ ...p, ethnicity: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-nat" className="block text-xs font-semibold text-slate-800">สัญชาติ</label>
            <input id="cm-nat" value={form.nationality || ''} onChange={(e) => setForm((p) => ({ ...p, nationality: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="space-y-1">
            <label htmlFor="cm-email" className="block text-xs font-semibold text-slate-800">อีเมล</label>
            <input id="cm-email" type="email" value={form.email || ''} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <input aria-label="ที่อยู่เลขที่" placeholder="ที่อยู่เลขที่" value={form.address_no || ''} onChange={(e) => setForm((p) => ({ ...p, address_no: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input aria-label="หมู่ที่" placeholder="หมู่ที่" value={form.moo || ''} onChange={(e) => setForm((p) => ({ ...p, moo: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input aria-label="ตรอก/ซอย/ถนน" placeholder="ตรอก/ซอย/ถนน" value={form.road_soi || ''} onChange={(e) => setForm((p) => ({ ...p, road_soi: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input aria-label="รหัสไปรษณีย์" maxLength={5} inputMode="numeric" placeholder="รหัสไปรษณีย์" value={form.postcode || ''} onChange={(e) => setForm((p) => ({ ...p, postcode: e.target.value.replace(/\D/g, '') }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input aria-label="ตำบล/แขวง" placeholder="ตำบล/แขวง" value={form.subdistrict || ''} onChange={(e) => setForm((p) => ({ ...p, subdistrict: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <input aria-label="อำเภอ/เขต" placeholder="อำเภอ/เขต" value={form.district || ''} onChange={(e) => setForm((p) => ({ ...p, district: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          <select aria-label="จังหวัด" value={form.province || ''} onChange={(e) => setForm((p) => ({ ...p, province: e.target.value }))} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="">-- เลือกจังหวัด --</option>
            {THAI_PROVINCES.map((prov) => <option key={prov} value={prov}>{prov}</option>)}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="cm-soc" className="block text-xs font-semibold text-slate-800">ตำแหน่งทางสังคม (เช่น กำนัน ผู้ใหญ่บ้าน)</label>
          <input id="cm-soc" value={form.social_position || ''} onChange={(e) => setForm((p) => ({ ...p, social_position: e.target.value }))} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm">
          <label className="flex items-center gap-2.5 font-medium text-slate-800"><input type="checkbox" checked={Boolean(form.is_establishment_applicant)} onChange={(e) => setForm((p) => ({ ...p, is_establishment_applicant: e.target.checked }))} className="h-4 w-4 rounded" /><span>ผู้ร่วมยื่นคำขอจัดตั้งศูนย์</span></label>
          <label className="flex items-center gap-2.5 font-medium text-slate-800"><input type="checkbox" checked={Boolean(form.is_trained_mediator)} onChange={(e) => setForm((p) => ({ ...p, is_trained_mediator: e.target.checked }))} className="h-4 w-4 rounded" /><span>ผ่านการอบรมผู้ไกล่เกลี่ยตาม พ.ร.บ. 2562</span></label>
          <label className="flex items-center gap-2.5 font-medium text-slate-800"><input type="checkbox" checked={Boolean(form.is_trained_center_committee)} onChange={(e) => setForm((p) => ({ ...p, is_trained_center_committee: e.target.checked }))} className="h-4 w-4 rounded" /><span>ผ่านการอบรมคณะทำงานบริหารศูนย์ฯ</span></label>
          <label className="flex items-center gap-2.5 font-medium text-slate-800"><input type="checkbox" checked={form.is_competent !== false} onChange={(e) => setForm((p) => ({ ...p, is_competent: e.target.checked }))} className="h-4 w-4 rounded" /><span>ไม่เป็นคนไร้ความสามารถ / เสมือนไร้ความสามารถ / วิกลจริต</span></label>
          <label className="flex items-center gap-2.5 font-medium text-slate-800"><input type="checkbox" checked={form.has_no_imprisonment !== false} onChange={(e) => setForm((p) => ({ ...p, has_no_imprisonment: e.target.checked }))} className="h-4 w-4 rounded" /><span>ไม่เคยรับโทษจำคุกโดยคำพิพากษาถึงที่สุดให้จำคุก</span></label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <input aria-label="รุ่นที่อบรม" placeholder="รุ่นที่อบรม" value={form.training_batch || ''} onChange={(e) => setForm((p) => ({ ...p, training_batch: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          <input aria-label="เลขวุฒิบัตร" placeholder="เลขที่วุฒิบัตร" value={form.certificate_no || ''} onChange={(e) => setForm((p) => ({ ...p, certificate_no: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          <input aria-label="เลขคำสั่งแต่งตั้ง" placeholder="เลขคำสั่งแต่งตั้ง" value={form.order_no || ''} onChange={(e) => setForm((p) => ({ ...p, order_no: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          <input aria-label="ปีคำสั่ง" placeholder="ปีคำสั่ง พ.ศ." value={form.order_year || ''} onChange={(e) => setForm((p) => ({ ...p, order_year: e.target.value }))} className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            <span>บันทึกข้อมูลคณะทำงาน</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
