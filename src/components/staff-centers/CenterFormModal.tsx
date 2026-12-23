'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Save, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { isPendingCenterStatus, isReadyCenterStatus } from '@/config/centerStandards';
import { deriveOwnerRefCode } from '@/utils/registrarDocFormatters';
import type { MasterCenter } from '@/types/staffCenters';
import type { VenueCategory } from '@/config/venueOptions';
import { fetchRegistrySettings } from '@/services/registrySettingsService';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { CenterApplicationFields } from './CenterApplicationFields';
import { CenterCodeFields, getCenterCode } from './CenterCodeFields';
import { CenterCoordinatesFields } from './CenterCoordinatesFields';
import { CenterLocationFields } from './CenterLocationFields';
import { CenterRegistryFields } from './CenterRegistryFields';

interface CenterFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: MasterCenter | null;
  defaultProvince?: string;
  userId: string;
  isSuperAdmin?: boolean;
  onSave: (payload: Partial<MasterCenter>, id?: string) => Promise<void>;
}

interface GeoRow {
  district: string;
  subdistrict: string;
  postcode: string;
  dopaCode4: string;
}

interface ExistingCenterRef {
  district: string;
  subdistrict: string;
  center_code: string | null;
}

export function CenterFormModal({
  open,
  onClose,
  editing,
  defaultProvince,
  userId,
  isSuperAdmin = false,
  onSave,
}: CenterFormModalProps) {
  const [form, setForm] = useState<Partial<MasterCenter>>({});
  const [geoRows, setGeoRows] = useState<GeoRow[]>([]);
  const [existingCenters, setExistingCenters] = useState<ExistingCenterRef[]>([]);
  const [provinceAbbr, setProvinceAbbr] = useState('');
  const [loadedProvince, setLoadedProvince] = useState('');
  const [venueCategories, setVenueCategories] = useState<VenueCategory[]>([]);
  const [saving, setSaving] = useState(false);
  const [sequenceEdit, setSequenceEdit] = useState({ prefix: '', value: '' });
  const [unlockRegistry, setUnlockRegistry] = useState(false);
  const [unlockCenterCode, setUnlockCenterCode] = useState(false);
  const [error, setError] = useState('');
  const updateFields = (values: Partial<MasterCenter>) => setForm((previous) => ({ ...previous, ...values }));

  const isRegistered = Boolean(
    editing &&
    !editing.termination_order_no?.trim() &&
    editing.status !== 'ยุติ' &&
    !isPendingCenterStatus(editing.status) &&
    !isReadyCenterStatus(editing.status)
  );

  useEffect(() => {
    if (!open) return;
    fetchRegistrySettings().then((s) => setVenueCategories(s.venue_categories)).catch(() => {});
    setError('');
    setSequenceEdit({ prefix: '', value: '' });
    setUnlockRegistry(false);
    setUnlockCenterCode(false);
    if (editing) {
      setForm({ ...editing });
    } else {
      setForm({
        fiscal_year: String(new Date().getFullYear() + 543),
        center_code: '',
        venue_type: '',
        organization_type: '',
        address_no: '',
        moo: '',
        village_or_building: '',
        road_soi: '',
        subdistrict: '',
        district: '',
        province: defaultProvince || '',
        postcode: '',
        phone: '',
        status: 'รอตรวจตั้ง',
        raw_lat_long: '',
      });
    }
  }, [open, editing, defaultProvince]);

  useEffect(() => {
    const controller = new AbortController();
    setGeoRows([]);
    setExistingCenters([]);
    setProvinceAbbr('');
    if (open && form.province) {
      supabase.auth.getSession()
        .then(({ data: { session } }) => fetch(
          `/api/staff-centers/geo-options?province=${encodeURIComponent(form.province || '')}`,
          {
            signal: controller.signal,
            headers: session ? { Authorization: `Bearer ${session.access_token}` } : undefined,
          },
        ))
        .then((response) => {
          if (!response.ok) throw new Error('โหลดข้อมูลพื้นที่ไม่สำเร็จ');
          return response.json();
        })
        .then((data) => {
          if (controller.signal.aborted) return;
          setGeoRows(Array.isArray(data.rows) ? data.rows : []);
          setExistingCenters(Array.isArray(data.existingCenters) ? data.existingCenters : []);
          setProvinceAbbr(data.provinceAbbr || '');
          setLoadedProvince(form.province || '');
        })
        .catch(() => {
          if (!controller.signal.aborted) setError('โหลดข้อมูลอ้างอิงพื้นที่ไม่สำเร็จ');
        });
    }
    return () => controller.abort();
  }, [open, form.province]);

  const districts = useMemo(
    () => [...new Set(geoRows.map((r) => r.district).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th')),
    [geoRows]
  );

  const subdistricts = useMemo(() => {
    const filtered = form.district ? geoRows.filter((r) => r.district === form.district) : geoRows;
    return [...new Set(filtered.map((r) => r.subdistrict).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th'));
  }, [geoRows, form.district]);

  const postcodes = useMemo(() => {
    let filtered = geoRows;
    if (form.district) filtered = filtered.filter((r) => r.district === form.district);
    if (form.subdistrict) filtered = filtered.filter((r) => r.subdistrict === form.subdistrict);
    const list = [...new Set(filtered.map((r) => (r.postcode || '').trim()).filter(Boolean))].sort();
    if (form.postcode && !list.includes(form.postcode)) list.unshift(form.postcode);
    return list;
  }, [geoRows, form.district, form.subdistrict, form.postcode]);

  const areaCode = geoRows.find((row) =>
    row.district === form.district && row.subdistrict === form.subdistrict
  )?.dopaCode4;
  const { prefix: codePrefix, suggested, used } = getCenterCode(areaCode, loadedProvince === form.province ? provinceAbbr : '', existingCenters);
  const sequence = codePrefix && sequenceEdit.prefix === codePrefix ? sequenceEdit.value : suggested;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    if (!editing && (!codePrefix || !/^\d{2}$/.test(sequence) || sequence === '00' || used.has(sequence))) {
      setError(!codePrefix
        ? 'กรุณาเลือกพื้นที่ที่มีรหัสอ้างอิงมหาดไทย'
        : 'กรุณากรอกเลขลำดับ 01–99 ที่ยังไม่ถูกใช้ในพื้นที่นี้');
      return;
    }
    setSaving(true);
    try {
      const nextCode = editing ? form.center_code : codePrefix + sequence;
      const payload = editing
        ? {
            ...form,
            owner_ref_code: deriveOwnerRefCode(nextCode),
          }
        : {
            ...form,
            name: (form.name || '').trim() || (form.village_or_building || '').trim() || 'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน',
            center_code: nextCode,
            owner_ref_code: deriveOwnerRefCode(nextCode),
            status: 'รอตรวจตั้ง',
            area_code: areaCode,
            province_abbr: provinceAbbr,
            center_seq: sequence,
          };
      await onSave(payload, editing?.id);
      onClose();
    } catch {
      setError('บันทึกข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editing ? 'แก้ไขข้อมูลศูนย์ไกล่เกลี่ยฯ' : 'บันทึกคำขอจัดตั้งศูนย์'}
      subtitle={editing?.center_code || 'กรอกข้อมูลจากเอกสารคำขอที่ได้รับ'}
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {open && <CenterCoordinatesFields form={form} onChange={updateFields}>
          <CenterApplicationFields form={form} disabled={isRegistered && !unlockRegistry} onChange={updateFields} />
        </CenterCoordinatesFields>}

        <CenterLocationFields form={form} editing={Boolean(editing)} lockArea={isRegistered && !unlockRegistry} districts={districts} subdistricts={subdistricts}
          postcodes={postcodes} venueCategories={venueCategories} onChange={updateFields}
          centerCode={editing ? undefined : (
            <CenterCodeFields prefix={codePrefix} sequence={sequence}
              onChange={(value) => setSequenceEdit({ prefix: codePrefix, value })} />
          )} />

        {editing && (
          <CenterRegistryFields
            form={form}
            userId={userId}
            isRegistered={isRegistered}
            isSuperAdmin={isSuperAdmin}
            unlockRegistry={unlockRegistry}
            onToggleUnlockRegistry={() => setUnlockRegistry((v) => !v)}
            unlockCenterCode={unlockCenterCode}
            onToggleUnlockCenterCode={() => setUnlockCenterCode((v) => !v)}
            onChange={updateFields}
          />
        )}

        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700">ยกเลิก</button>
          <button type="submit" disabled={saving || (!editing && !codePrefix)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
            <span>{editing ? 'บันทึกข้อมูลศูนย์' : 'บันทึกคำขอ'}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
