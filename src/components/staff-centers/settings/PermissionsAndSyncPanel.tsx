'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Building2, Lock } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useFeedback } from '@/components/ui/ToastProvider';

interface AuthorizedStaffRow {
  id: string;
  unit_code: string;
  name: string | null;
  central_group: string | null;
}

export function PermissionsAndSyncPanel() {
  const { toast, confirm } = useFeedback();
  const [rows, setRows] = useState<AuthorizedStaffRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingMsg, setSyncingMsg] = useState<string | null>(null);
  const isTraining = process.env.NEXT_PUBLIC_APP_ENV === 'training';

  useEffect(() => {
    supabase
      .from('app_user_profiles')
      .select('id, unit_code, name, central_group')
      .eq('can_manage_registry', true)
      .like('unit_code', 'KSR-%')
      .order('central_group', { ascending: true })
      .order('name', { ascending: true })
      .then(
        ({ data }) => {
          setRows((data as AuthorizedStaffRow[]) || []);
          setLoading(false);
        },
        () => setLoading(false)
      );
  }, []);

  const handleTrainingSync = async () => {
    if (!isTraining) return;
    const ok = await confirm({
      title: 'ยืนยันการดึงข้อมูลล่าสุดเข้าห้องฝึกอบรม',
      message: 'ระบบจะดึงข้อมูลทะเบียนศูนย์ล่าสุดจากระบบจริงมาวางในห้องฝึกอบรม (ไม่กระทบฐานข้อมูลจริง) ต้องการดำเนินการต่อใช่หรือไม่?',
      confirmLabel: 'ยืนยันดึงข้อมูล',
    });
    if (!ok) return;

    setSyncingMsg('กำลังส่งคำสั่งซิงค์ข้อมูลเข้าห้องฝึกอบรม (ประมาณ 1–2 นาที)...');
    try {
      const { data: sess } = await supabase.auth.getSession();
      const res = await fetch('/api/staff-centers/sync-training', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` },
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || 'ส่งคำสั่งซิงค์ไม่สำเร็จ', 'error');
        return;
      }
      for (let i = 0; i < 36; i++) {
        await new Promise((r) => setTimeout(r, 5000));
        const stRes = await fetch('/api/staff-centers/sync-status', {
          headers: { Authorization: `Bearer ${sess.session?.access_token || ''}` },
        });
        const st = await stRes.json();
        if (st.status === 'completed') {
          if (st.conclusion === 'success') toast('ซิงค์ข้อมูลห้องฝึกอบรมเสร็จสมบูรณ์แล้ว');
          else toast(`ซิงค์ไม่สำเร็จ (${st.conclusion || 'error'})`, 'error');
          return;
        }
      }
      toast('กำลังประมวลผลเบื้องหลังต่อใน GitHub Actions', 'info');
    } finally {
      setSyncingMsg(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">รายชื่อผู้มีสิทธิ์จัดการทะเบียนศูนย์ (ซิงค์อัตโนมัติจาก All KSR)</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              ระบบอ้างอิงโครงสร้างบุคลากรจากเมนู <strong>HR ในระบบ All KSR</strong> โดยตรง อนุญาตเฉพาะ <strong>เจ้าหน้าที่กลุ่มงานสนับสนุนศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน</strong> และ <strong>ผู้ดูแลระบบสูงสุด</strong> เท่านั้น (หากมีการย้ายกลุ่มงานให้ปรับที่ระบบ All KSR ที่เดียว)
            </p>
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">กำลังตรวจสอบรายชื่อผู้มีสิทธิ์...</p>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">ยังไม่มีประวัติเจ้าหน้าที่เข้าสู่ระบบผ่าน All KSR SSO</p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{r.name || r.unit_code}</p>
                  <p className="truncate text-xs text-slate-500">{r.central_group || 'ส่วนกลาง'}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <ShieldCheck className="h-3.5 w-3.5" />ซิงค์จาก All KSR
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {isTraining ? (
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-5">
          <div className="flex items-start gap-2.5">
            <RefreshCw className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <h3 className="text-sm font-bold text-amber-950">เครื่องมือห้องฝึกอบรม: ซิงค์ข้อมูลล่าสุดจากระบบจริง</h3>
              <p className="mt-0.5 text-xs text-amber-900">
                ใช้สำหรับคัดลอกข้อมูลทะเบียนศูนย์ล่าสุดจากระบบจริงเข้ามาทดลองใช้งานในห้องฝึกอบรมเท่านั้น
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={Boolean(syncingMsg)}
            onClick={handleTrainingSync}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-xs font-bold text-amber-950 shadow-xs hover:bg-amber-100 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${syncingMsg ? 'animate-spin' : ''}`} />
            <span>{syncingMsg || 'ดึงข้อมูลล่าสุดเข้าห้องฝึกอบรม'}</span>
          </button>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          <div>
            <h3 className="text-sm font-bold text-emerald-950">ตัดการเชื่อมต่อจาก Google Sheets ถาวรแล้ว</h3>
            <p className="mt-0.5 text-xs leading-relaxed text-emerald-900">
              ระบบทะเบียนศูนย์ใช้ฐานข้อมูลกลาง UMD เป็นแหล่งข้อมูลหลักเพียงแห่งเดียว และปิดคำสั่งซิงค์จาก Google Sheets ถาวร เพื่อป้องกันการเขียนทับข้อมูลที่เจ้าหน้าที่บันทึกบนเว็บ
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
