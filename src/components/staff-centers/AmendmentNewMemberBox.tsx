'use client';

import React, { useState } from 'react';
import { Loader2, MapPin, Plus, Search, Trash2, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { COMMITTEE_ROLE_OPTIONS } from '@/config/centerStandards';
import type { StagedNewCommitteeMember } from '@/types/staffCenters';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { CommitteeNewMemberAddressFields, type MemberAddressDraft } from './CommitteeNewMemberAddressFields';

interface Props {
  newMembers: StagedNewCommitteeMember[];
  defaultLocation?: {
    province?: string | null;
    district?: string | null;
    subdistrict?: string | null;
    postcode?: string | null;
  };
  headingLabel?: string;
  onChange: (next: StagedNewCommitteeMember[]) => void;
}

function isValidCitizenChecksum(cid: string): boolean {
  if (!/^\d{13}$/.test(cid)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(cid[i]) * (13 - i);
  return (11 - (sum % 11)) % 10 === Number(cid[12]);
}

function buildEmptyAddress(loc?: Props['defaultLocation']): MemberAddressDraft {
  return {
    address_no: '',
    moo: '',
    village_or_building: '',
    road_soi: '',
    province: loc?.province || '',
    district: loc?.district || '',
    subdistrict: loc?.subdistrict || '',
    postcode: loc?.postcode || '',
  };
}

export function AmendmentNewMemberBox({
  newMembers,
  defaultLocation,
  headingLabel = 'รายชื่อผู้ได้รับแต่งตั้งใหม่ทดแทน / เพิ่มเติม',
  onChange,
}: Props) {
  const { toast } = useFeedback();
  const [openAdd, setOpenAdd] = useState(false);
  const [checking, setChecking] = useState(false);
  const [citizenId, setCitizenId] = useState('');
  const [title, setTitle] = useState('นาย');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [role, setRole] = useState<string>('คณะทำงาน');
  const [phone, setPhone] = useState('');
  const [socialPos, setSocialPos] = useState('');
  const [trained, setTrained] = useState(false);
  const [certNo, setCertNo] = useState('');
  const [batch, setBatch] = useState('');
  const [addr, setAddr] = useState<MemberAddressDraft>(() => buildEmptyAddress(defaultLocation));

  const handleCheckMediator = async () => {
    const clean = citizenId.replace(/\D/g, '');
    if (!isValidCitizenChecksum(clean)) {
      toast('เลขบัตรประชาชน 13 หลักไม่ถูกต้องตามสูตรตรวจสอบ', 'error');
      return;
    }
    setChecking(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch(`/api/staff-centers/check-mediator?citizen_id=${clean}`, {
        headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` },
      });
      const m = await res.json();
      if (m?.found) {
        if (m.title) setTitle(m.title);
        if (m.first_name) setFirstName(m.first_name);
        if (m.last_name) setLastName(m.last_name);
        if (m.phone) setPhone(String(m.phone).replace(/\D/g, '').slice(0, 10));
        if (m.social_position) setSocialPos(m.social_position);
        if (m.is_trained_mediator) setTrained(true);
        if (m.certificate_no) setCertNo(m.certificate_no);
        if (m.training_batch) setBatch(m.training_batch);
        setAddr((prev) => ({
          address_no: m.address_no || prev.address_no,
          moo: m.moo || prev.moo,
          village_or_building: m.village_or_building || prev.village_or_building,
          road_soi: m.road_soi || prev.road_soi,
          province: m.province || prev.province,
          district: m.district || prev.district,
          subdistrict: m.subdistrict || prev.subdistrict,
          postcode: m.postcode || prev.postcode,
        }));
        toast('ดึงข้อมูลประวัติและที่อยู่จากระบบสำเร็จ');
      } else {
        toast('ไม่พบประวัติในระบบ สามารถกรอกชื่อและที่อยู่เองได้', 'info');
      }
    } catch {
      toast('ตรวจสอบข้อมูลจากระบบไม่สำเร็จ', 'error');
    } finally {
      setChecking(false);
    }
  };

  const handleAdd = () => {
    const cleanCid = citizenId.replace(/\D/g, '');
    if (!isValidCitizenChecksum(cleanCid)) {
      toast('กรุณากรอกเลขบัตรประชาชน 13 หลักให้ถูกต้อง', 'error');
      return;
    }
    if (!firstName.trim() || !lastName.trim()) {
      toast('กรุณาระบุชื่อและนามสกุลผู้ได้รับแต่งตั้งใหม่', 'error');
      return;
    }
    if (phone.trim() && !/^0\d{9}$/.test(phone.trim())) {
      toast('เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลักขึ้นต้นด้วย 0', 'error');
      return;
    }
    if (newMembers.some((x) => x.citizen_id === cleanCid)) {
      toast('เลขบัตรประชาชนนี้อยู่ในรายการแต่งตั้งใหม่แล้ว', 'error');
      return;
    }
    onChange([
      ...newMembers,
      {
        temp_id: `nm-${Date.now()}`,
        citizen_id: cleanCid,
        title: title.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        committee_role: role,
        phone: phone.trim(),
        social_position: socialPos.trim(),
        address_no: addr.address_no.trim(),
        moo: addr.moo.trim(),
        village_or_building: addr.village_or_building.trim(),
        road_soi: addr.road_soi.trim(),
        province: addr.province,
        district: addr.district,
        subdistrict: addr.subdistrict,
        postcode: addr.postcode.trim(),
        is_trained_mediator: trained,
        certificate_no: certNo.trim(),
        training_batch: batch.trim(),
      },
    ]);
    setCitizenId('');
    setFirstName('');
    setLastName('');
    setPhone('');
    setSocialPos('');
    setCertNo('');
    setBatch('');
    setTrained(false);
    setAddr(buildEmptyAddress(defaultLocation));
    setOpenAdd(false);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-950">
          <UserPlus className="h-4 w-4 text-emerald-700" />
          {headingLabel} ({newMembers.length.toLocaleString('th-TH')} คน)
        </span>
        <button
          type="button"
          onClick={() => setOpenAdd((v) => !v)}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{openAdd ? 'ซ่อนฟอร์มเพิ่มคนใหม่' : 'เพิ่มคนใหม่เข้าชุดคำสั่งนี้'}</span>
        </button>
      </div>

      {newMembers.length > 0 && (
        <div className="space-y-1.5">
          {newMembers.map((nm) => {
            const addrSummary = [nm.address_no && `เลขที่ ${nm.address_no}`, nm.moo && `ม.${nm.moo}`, nm.province && formatThaiArea(nm.subdistrict, nm.district, nm.province)].filter(Boolean).join(' ');
            return (
              <div key={nm.temp_id} className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs">
                <div className="min-w-0 space-y-0.5">
                  <div>
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">แต่งตั้งใหม่</span>{' '}
                    <strong className="text-slate-900">{nm.title}{nm.first_name} {nm.last_name}</strong>{' '}
                    <span className="font-semibold text-blue-700">({nm.committee_role})</span>
                  </div>
                  {addrSummary && (
                    <p className="flex items-center gap-1 text-[11px] text-slate-500">
                      <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate">{addrSummary} {nm.postcode || ''}</span>
                    </p>
                  )}
                </div>
                <button type="button" aria-label="ลบรายชื่อแต่งตั้งใหม่" onClick={() => onChange(newMembers.filter((x) => x.temp_id !== nm.temp_id))} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {openAdd && (
        <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-white p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input aria-label="เลขบัตรประชาชน 13 หลัก" inputMode="numeric" maxLength={13} placeholder="เลขบัตรประชาชน 13 หลัก *" value={citizenId} onChange={(e) => setCitizenId(e.target.value.replace(/\D/g, '').slice(0, 13))} className="min-h-10 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-base" />
            <button type="button" disabled={checking} onClick={handleCheckMediator} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100">
              {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              <span>ดึงจากทะเบียนผู้ไกล่เกลี่ย</span>
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input aria-label="คำนำหน้า" placeholder="คำนำหน้า" value={title} onChange={(e) => setTitle(e.target.value)} className="min-h-10 rounded-lg border border-slate-300 px-2.5 py-1.5 text-base" />
            <input aria-label="ชื่อจริง" placeholder="ชื่อ *" value={firstName} onChange={(e) => setFirstName(e.target.value)} className="min-h-10 rounded-lg border border-slate-300 px-2.5 py-1.5 text-base" />
            <input aria-label="นามสกุล" placeholder="นามสกุล *" value={lastName} onChange={(e) => setLastName(e.target.value)} className="min-h-10 rounded-lg border border-slate-300 px-2.5 py-1.5 text-base" />
            <select aria-label="ตำแหน่งที่แต่งตั้ง" value={role} onChange={(e) => setRole(e.target.value)} className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold">
              {COMMITTEE_ROLE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input type="tel" inputMode="tel" maxLength={10} pattern="0[0-9]{9}" placeholder="เบอร์มือถือ เช่น 0812345678" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} className="min-h-10 rounded-lg border border-slate-300 px-2.5 py-1.5 text-base" />
            <input placeholder="ตำแหน่งทางสังคม/อาชีพ (ถ้ามี)" value={socialPos} onChange={(e) => setSocialPos(e.target.value)} className="min-h-10 rounded-lg border border-slate-300 px-2.5 py-1.5 text-base" />
            <input placeholder="เลขที่วุฒิบัตร (ถ้ามี)" value={certNo} onChange={(e) => setCertNo(e.target.value)} className="min-h-10 rounded-lg border border-slate-300 px-2.5 py-1.5 text-base" />
          </div>
          <CommitteeNewMemberAddressFields value={addr} onChange={(patch) => setAddr((p) => ({ ...p, ...patch }))} />
          <div className="flex justify-end">
            <button type="button" onClick={handleAdd} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
              <Plus className="h-4 w-4" /><span>ยืนยันเพิ่มรายชื่อนี้</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
