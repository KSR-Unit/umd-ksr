'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckSquare, ChevronRight, FolderPlus, MapPin, Phone, Plus, ShoppingBasket } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { MasterCenter, OrderBatchRecord, OrderBatchType } from '@/types/staffCenters';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';
import { OrderBatchCard } from './OrderBatchCard';
import { BatchRegisterModal } from './BatchRegisterModal';
import { BatchAmendmentOrderModal } from './BatchAmendmentOrderModal';
import { BatchExtensionOrderModal } from './BatchExtensionOrderModal';
import { BatchTerminationOrderModal } from './BatchTerminationOrderModal';
import { AddCenterToQueueModal } from './AddCenterToQueueModal';

const DEFAULT_PREFIX_MAP: Record<OrderBatchType, string> = {
  establishment: 'ชุดเสนอขึ้นทะเบียนศูนย์',
  amendment: 'ชุดคำสั่งแก้ไขคณะทำงาน',
  extension: 'ชุดคำสั่งต่อวาระคณะทำงาน',
  termination: 'ชุดคำสั่งยุบ/ยกเลิกศูนย์',
};

interface Props {
  batchType: OrderBatchType;
  province: string;
  searchTerm: string;
  isAdmin: boolean;
  userId: string;
  onChanged: () => void;
}

export function OrderBatchWorkspace({ batchType, province, searchTerm, isAdmin, userId, onChanged }: Props) {
  const { toast, confirm } = useFeedback();
  const [batches, setBatches] = useState<OrderBatchRecord[]>([]);
  const [unassigned, setUnassigned] = useState<MasterCenter[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetBatchId, setTargetBatchId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [signingBatch, setSigningBatch] = useState<OrderBatchRecord | null>(null);
  const [addToQueueOpen, setAddToQueueOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const qs = new URLSearchParams({ type: batchType, province });
      const res = await fetch(`/api/staff-centers/order-batches?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'โหลดชุดเสนอลงนามไม่สำเร็จ');
      const nextBatches = (json.batches || []) as OrderBatchRecord[];
      setBatches(nextBatches);
      setUnassigned((json.unassigned || []) as MasterCenter[]);
      setSelectedIds([]);
      const firstDraft = nextBatches.find((b) => b.batch_status === 'draft');
      setTargetBatchId(firstDraft?.id || '');
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'โหลดข้อมูลไม่สำเร็จ', 'error');
    } finally {
      setLoading(false);
    }
  }, [batchType, province, toast]);

  useEffect(() => { loadWorkspace(); }, [loadWorkspace]);

  const draftBatches = useMemo(() => batches.filter((b) => b.batch_status === 'draft'), [batches]);

  const visibleUnassigned = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return unassigned;
    return unassigned.filter((c) =>
      [c.center_code, c.name, c.subdistrict, c.district, c.province]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [unassigned, searchTerm]);

  const postBatchAction = async (payload: Record<string, any>) => {
    setBusy(true);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/order-batches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session?.access_token || ''}` },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'ดำเนินการไม่สำเร็จ');
      await loadWorkspace();
      onChanged();
      return true;
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'ดำเนินการไม่สำเร็จ', 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent, attachSelected = false) => {
    e.preventDefault();
    const defaultPrefix = DEFAULT_PREFIX_MAP[batchType];
    const title = newTitle.trim() || `${defaultPrefix} #${batches.length + 1}`;
    const ok = await postBatchAction({
      action: 'create',
      batchType,
      title,
      notes: newNotes,
      centerIds: attachSelected ? selectedIds : [],
    });
    if (ok) {
      toast(`สร้าง "${title}" เรียบร้อยแล้ว`);
      setCreating(false);
      setNewTitle('');
      setNewNotes('');
    }
  };

  const handleCreateFromSelected = async () => {
    if (selectedIds.length === 0) return;
    const defaultPrefix = DEFAULT_PREFIX_MAP[batchType];
    const title = `${defaultPrefix} #${batches.length + 1}`;
    const ok = await postBatchAction({ action: 'create', batchType, title, centerIds: selectedIds });
    if (ok) toast(`จัด "${title}" จำนวน ${selectedIds.length.toLocaleString('th-TH')} ศูนย์เรียบร้อยแล้ว`);
  };

  const handleAddToBatch = async () => {
    if (!targetBatchId || selectedIds.length === 0) return;
    const ok = await postBatchAction({ action: 'add_centers', batchId: targetBatchId, centerIds: selectedIds });
    if (ok) toast(`เพิ่ม ${selectedIds.length.toLocaleString('th-TH')} ศูนย์เข้าชุดเรียบร้อยแล้ว`);
  };

  const handleDeleteBatch = async (b: OrderBatchRecord) => {
    const okConfirm = await confirm({
      title: 'ยกเลิกชุดเสนอลงนาม',
      message: `ต้องการยกเลิก "${b.title}" และคืนศูนย์ทั้งหมด (${b.centers.length.toLocaleString('th-TH')} ศูนย์) กลับไปกองยังไม่จัดชุดใช่หรือไม่?`,
      confirmLabel: 'ยกเลิกชุดนี้',
    });
    if (!okConfirm) return;
    const ok = await postBatchAction({ action: 'delete_batch', batchId: b.id });
    if (ok) toast('ยกเลิกชุดและคืนศูนย์กลับกองกลางเรียบร้อยแล้ว');
  };

  const toggleVisibleAll = () => {
    const visIds = visibleUnassigned.map((c) => c.id);
    const allSel = visIds.length > 0 && visIds.every((id) => selectedIds.includes(id));
    setSelectedIds((prev) => (allSel ? prev.filter((id) => !visIds.includes(id)) : Array.from(new Set([...prev, ...visIds]))));
  };

  if (loading) return <RlpdLoadingIndicator message="กำลังโหลดชุดเสนอลงนามและศูนย์ที่ยังไม่จัดชุด..." />;

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShoppingBasket className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              ชุดเสนอลงนาม ({batches.length.toLocaleString('th-TH')} ชุด)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /><span>สร้างชุดเสนอลงนามใหม่</span>
          </button>
        </div>

        {creating && (
          <form onSubmit={(e) => handleCreateBatch(e, false)} className="grid grid-cols-1 gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 sm:grid-cols-3">
            <input
              placeholder={`ชื่อชุด เช่น ${DEFAULT_PREFIX_MAP[batchType]} #${batches.length + 1}`}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base"
            />
            <input
              placeholder="หมายเหตุชุด (ถ้ามี)"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base"
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className="min-h-10 flex-1 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-700">บันทึกสร้างชุด</button>
              <button type="button" onClick={() => setCreating(false)} className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">ยกเลิก</button>
            </div>
          </form>
        )}

        {batches.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
            ยังไม่มีชุดเสนอลงนามค้างอยู่ สามารถกด &quot;สร้างชุดเสนอลงนามใหม่&quot; หรือติ๊กเลือกศูนย์ด้านล่างเพื่อจัดเข้าชุดได้ทันที
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {batches.map((b) => (
              <OrderBatchCard
                key={b.id}
                batch={b}
                busy={busy}
                onRemoveCenter={(bid, cid) => postBatchAction({ action: 'remove_center', batchId: bid, centerId: cid })}
                onToggleStatus={(batch) =>
                  postBatchAction({
                    action: 'update_status',
                    batchId: batch.id,
                    batchStatus: batch.batch_status === 'draft' ? 'submitted' : 'draft',
                  })
                }
                onDeleteBatch={handleDeleteBatch}
                onOpenSignModal={(batch) => setSigningBatch(batch)}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-slate-900">
              ศูนย์ที่ยังไม่จัดชุด ({visibleUnassigned.length.toLocaleString('th-TH')} ศูนย์)
            </span>
            {batchType !== 'establishment' && (
              <button
                type="button"
                onClick={() => setAddToQueueOpen(true)}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white shadow-xs hover:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>เพิ่มศูนย์ที่ขึ้นทะเบียนแล้วเข้าคิวนี้</span>
              </button>
            )}
            {visibleUnassigned.length > 0 && (
              <button type="button" onClick={toggleVisibleAll} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100">
                <CheckSquare className="h-3.5 w-3.5" /><span>สลับเลือกทั้งหมด</span>
              </button>
            )}
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-blue-700">เลือกแล้ว {selectedIds.length.toLocaleString('th-TH')} ศูนย์:</span>
              {draftBatches.length > 0 && (
                <>
                  <select aria-label="เลือกชุดที่จะใส่" value={targetBatchId} onChange={(e) => setTargetBatchId(e.target.value)} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold">
                    {draftBatches.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                  </select>
                  <button type="button" disabled={busy} onClick={handleAddToBatch} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white hover:bg-blue-700">
                    <span>หยิบใส่ชุดนี้</span>
                  </button>
                </>
              )}
              <button type="button" disabled={busy} onClick={handleCreateFromSelected} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
                <FolderPlus className="h-3.5 w-3.5" /><span>สร้างชุดใหม่จากที่เลือก</span>
              </button>
            </div>
          )}
        </div>

        {visibleUnassigned.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            {unassigned.length === 0 ? 'ศูนย์ทั้งหมดถูกจัดเข้าชุดเสนอลงนามเรียบร้อยแล้ว' : 'ไม่พบศูนย์ที่ตรงกับคำค้นหา'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visibleUnassigned.map((c) => {
              const checked = selectedIds.includes(c.id);
              const stagedCount = (c.pending_amendment_data?.changes?.length || 0) + (c.pending_amendment_data?.new_members?.length || 0);
              return (
                <div key={c.id} className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-xs transition ${checked ? 'border-blue-500 ring-1 ring-blue-500' : 'border-slate-200'}`}>
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input type="checkbox" checked={checked} onChange={() => setSelectedIds((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))} className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600" />
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-bold text-blue-700">{c.center_code}</span>
                      <h3 className="text-base font-bold text-slate-900">{formatThaiArea(c.subdistrict, c.district, c.province)}</h3>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{c.name}</span></p>
                      {batchType === 'amendment' && (
                        <p className="mt-1 text-[11px] font-semibold text-amber-800">
                          {stagedCount > 0
                            ? `รอคำสั่งแก้ไข ${stagedCount.toLocaleString('th-TH')} รายการ`
                            : c.pending_amendment_data?.reason || 'รอออกคำสั่งแก้ไขคณะทำงาน'}
                        </p>
                      )}
                      {batchType === 'extension' && (() => {
                        const ext = c.pending_extension_data;
                        const activeExt = (ext?.changes || []).filter((x) => x.term_status === 'active').length;
                        const newExt = ext?.new_members?.length || 0;
                        const label =
                          activeExt > 0 || newExt > 0
                            ? `ต่อวาระ ${activeExt.toLocaleString('th-TH')} คน${newExt > 0 ? ` • แต่งตั้งใหม่ ${newExt.toLocaleString('th-TH')} คน` : ''}`
                            : ext?.reason || 'รอออกคำสั่งต่อวาระคณะทำงาน';
                        return <p className="mt-1 text-[11px] font-semibold text-emerald-800">{label}</p>;
                      })()}
                      {batchType === 'termination' && (
                        <p className="mt-1 text-[11px] font-semibold text-rose-800">
                          {c.pending_termination_data?.reason || 'รอออกคำสั่งยุบ / ยกเลิกศูนย์'}
                        </p>
                      )}
                    </div>
                  </label>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{c.phone || '-'}</span>
                    <Link href={`/staff-centers/${c.id}`} className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline">จัดการแฟ้มศูนย์ <ChevronRight className="h-4 w-4" /></Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {batchType === 'establishment' ? (
        <BatchRegisterModal
          open={Boolean(signingBatch)}
          onClose={() => setSigningBatch(null)}
          defaultProvince={province}
          isAdmin={isAdmin}
          userId={userId}
          batchId={signingBatch?.id}
          batchTitle={signingBatch?.title}
          presetCenters={signingBatch?.centers}
          onSaved={() => { loadWorkspace(); onChanged(); }}
        />
      ) : batchType === 'amendment' ? (
        <BatchAmendmentOrderModal
          open={Boolean(signingBatch)}
          onClose={() => setSigningBatch(null)}
          defaultProvince={province}
          isAdmin={isAdmin}
          userId={userId}
          batchId={signingBatch?.id}
          batchTitle={signingBatch?.title}
          presetCenters={signingBatch?.centers}
          onSaved={() => { loadWorkspace(); onChanged(); }}
        />
      ) : batchType === 'extension' ? (
        <BatchExtensionOrderModal
          open={Boolean(signingBatch)}
          onClose={() => setSigningBatch(null)}
          userId={userId}
          batchId={signingBatch?.id}
          batchTitle={signingBatch?.title}
          presetCenters={signingBatch?.centers}
          onSaved={() => { loadWorkspace(); onChanged(); }}
        />
      ) : (
        <BatchTerminationOrderModal
          open={Boolean(signingBatch)}
          onClose={() => setSigningBatch(null)}
          userId={userId}
          batchId={signingBatch?.id}
          batchTitle={signingBatch?.title}
          presetCenters={signingBatch?.centers}
          onSaved={() => { loadWorkspace(); onChanged(); }}
        />
      )}
      {batchType !== 'establishment' && (
        <AddCenterToQueueModal
          open={addToQueueOpen}
          onClose={() => setAddToQueueOpen(false)}
          queueType={batchType}
          province={province}
          onAdded={() => { loadWorkspace(); onChanged(); }}
        />
      )}
    </div>
  );
}
