'use client';

import React, { useEffect, useState } from 'react';
import { CheckSquare, Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { MasterCenter } from '@/types/staffCenters';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { useFeedback } from '@/components/ui/ToastProvider';
import { formatThaiArea } from '@/utils/formatThaiArea';

interface BatchRegisterModalProps {
  open: boolean;
  onClose: () => void;
  centers: MasterCenter[];
  onSaved: () => void;
}

export function BatchRegisterModal({ open, onClose, centers, onSaved }: BatchRegisterModalProps) {
  const { toast } = useFeedback();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [orderNo, setOrderNo] = useState('');
  const [orderYear, setOrderYear] = useState(String(new Date().getFullYear() + 543));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIds(centers.map((c) => c.id));
      setOrderNo('');
      setOrderYear(String(new Date().getFullYear() + 543));
    }
  }, [open, centers]);

  const toggleAll = () => {
    setSelectedIds((prev) => (prev.length === centers.length ? [] : centers.map((c) => c.id)));
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      toast('กรุณาเลือกศูนย์อย่างน้อย 1 ศูนย์', 'error');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase
        .from('mediation_centers')
        .update({
          status: 'ขึ้นทะเบียนแล้ว',
          order_no: orderNo.trim(),
          order_year: orderYear.trim(),
          updated_at: new Date().toISOString(),
        })
        .in('id', selectedIds);
      if (error) throw error;
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (token) {
        await fetch('/api/staff-centers/provision-center', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ centerIds: selectedIds }),
        }).catch(() => {});
      }
      toast(`ขึ้นทะเบียนเรียบร้อย ${selectedIds.length} ศูนย์ (คำสั่ง ${orderNo}/${orderYear})`);
      onSaved();
      onClose();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="เสนอขึ้นทะเบียนศูนย์เป็นชุด"
      subtitle="เลือกศูนย์ที่พร้อมจัดตั้งและระบุเลขคำสั่งตั้งศูนย์จากนายทะเบียน"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="br-order-no" className="block text-sm font-semibold text-slate-800">
              เลขคำสั่งตั้งศูนย์ <span className="text-red-600">*</span>
            </label>
            <input
              id="br-order-no"
              required
              placeholder="เช่น 12/2569"
              value={orderNo}
              onChange={(e) => setOrderNo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="br-order-yr" className="block text-sm font-semibold text-slate-800">
              ปีคำสั่ง (พ.ศ.) <span className="text-red-600">*</span>
            </label>
            <input
              id="br-order-yr"
              required
              value={orderYear}
              onChange={(e) => setOrderYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">
              เลือกแล้ว {selectedIds.length} / {centers.length} ศูนย์
            </span>
            <button
              type="button"
              onClick={toggleAll}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{selectedIds.length === centers.length ? 'ยกเลิกทั้งหมด' : 'เลือกทั้งหมด'}</span>
            </button>
          </div>
          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            {centers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">ไม่มีศูนย์ในสถานะพร้อมจัดตั้ง</p>
            ) : (
              centers.map((c) => (
                <label
                  key={c.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:bg-blue-50/50"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(c.id)}
                    onChange={() => toggleOne(c.id)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="font-bold text-blue-700">{c.center_code}</span>
                  <span className="truncate font-medium text-slate-800">
                    {formatThaiArea(c.subdistrict, c.district, c.province)}
                  </span>
                </label>
              ))
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || selectedIds.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>บันทึกขึ้นทะเบียน ({selectedIds.length} ศูนย์)</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
