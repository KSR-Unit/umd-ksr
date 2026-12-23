'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/domain';

interface ReporterInfo {
  name: string;
  phone: string;
  role: string;
  ready: boolean;
}

const reporterCache = new Map<string, ReporterInfo>();

/**
 * ดึงข้อมูลผู้รายงาน (ชื่อ-สกุล, เบอร์โทร, ตำแหน่ง) จากบัญชีสมาชิกที่ล็อกอินอยู่
 */
export function useAutoReporter(profile?: UserProfile | null): ReporterInfo {
  const [info, setInfo] = useState<ReporterInfo>(() => {
    if (profile?.id && reporterCache.has(profile.id)) {
      return reporterCache.get(profile.id)!;
    }
    return {
      name: profile?.name || '',
      phone: profile?.phone || '',
      role: 'คณะทำงาน',
      ready: false,
    };
  });

  useEffect(() => {
    if (!profile?.id || profile.role !== 'user') return;
    if (profile.trainingMemberRole) {
      const cleanPhone = String(profile.phone || '').replace(/\D/g, '');
      const hasValidPhone = /^0[0-9]{9}$/.test(cleanPhone);
      const repName = profile.trainingReporterName || profile.name || '';
      setInfo({
        name: repName,
        phone: hasValidPhone ? cleanPhone : '',
        role: profile.trainingMemberRole,
        ready: Boolean(repName && hasValidPhone),
      });
      return;
    }
    if (reporterCache.has(profile.id)) {
      setInfo(reporterCache.get(profile.id)!);
      return;
    }
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session?.access_token) return;
      fetch('/api/committee/my-profile', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.found && d.fullName && /^0[0-9]{9}$/.test(String(d.phone || '').replace(/\D/g, ''))) {
            const next: ReporterInfo = {
              name: d.fullName,
              phone: String(d.phone).replace(/\D/g, ''),
              role: d.role || 'คณะทำงาน',
              ready: true,
            };
            reporterCache.set(profile.id, next);
            setInfo(next);
          }
        })
        .catch(() => {});
    });
  }, [profile?.id, profile?.role, profile?.name, profile?.phone, profile?.trainingMemberRole]);

  return info;
}
