'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { TrainingViewMode, UserProfile } from '@/types/domain';
import { isTrainingEnv } from '@/utils/env';

export interface PreviewCenterOption extends UserProfile {
  hasCommittees?: boolean;
}

export interface TrainingViewSimController {
  enabled: boolean;
  mode: TrainingViewMode;
  centers: PreviewCenterOption[];
  provinces: string[];
  selectedCenterId: string;
  selectedProvince: string;
  setMode: (mode: TrainingViewMode) => void;
  setSelectedCenterId: (id: string) => void;
  setSelectedProvince: (prov: string) => void;
  resetToAdmin: () => void;
}

const STORAGE_KEY = 'umd_training_view_sim_v2';

export function useTrainingViewSim(realProfile: UserProfile | null): {
  effectiveProfile: UserProfile | null;
  trainingSim: TrainingViewSimController;
} {
  const enabled = Boolean(isTrainingEnv() && realProfile?.role === 'admin');
  const [mode, setModeState] = useState<TrainingViewMode>('admin');
  const [centers, setCenters] = useState<PreviewCenterOption[]>([]);
  const [provinces, setProvinces] = useState<string[]>([]);
  const [selectedCenterId, setCenterIdState] = useState<string>('');
  const [selectedProvince, setProvinceState] = useState<string>('');

  // โหลดสถานะที่เลือกค้างไว้ใน sessionStorage
  useEffect(() => {
    if (!enabled) return;
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.mode) setModeState(parsed.mode);
        if (parsed.centerId) setCenterIdState(parsed.centerId);
        if (parsed.province) setProvinceState(parsed.province);
      }
    } catch {
      // ignore storage errors
    }
  }, [enabled]);

  const persist = useCallback((nextMode: TrainingViewMode, nextCenterId: string, nextProv: string) => {
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ mode: nextMode, centerId: nextCenterId, province: nextProv })
      );
    } catch {
      // ignore storage errors
    }
  }, []);

  // โหลดรายชื่อศูนย์และจังหวัดจริงในฐานข้อมูลฝึกอบรม
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active || !session?.access_token) return;
      try {
        const res = await fetch('/api/training/preview-options?action=options', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) return;
        const json = await res.json();
        if (!active) return;
        const loadedCenters: PreviewCenterOption[] = json.centers || [];
        const loadedProvinces: string[] = json.provinces || [];
        setCenters(loadedCenters);
        setProvinces(loadedProvinces);

        setCenterIdState((prev) => prev || loadedCenters[0]?.id || '');
        setProvinceState((prev) => prev || loadedCenters[0]?.province || loadedProvinces[0] || 'กรุงเทพมหานคร');
      } catch {
        // ignore fetch errors
      }
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  const setMode = useCallback(
    (nextMode: TrainingViewMode) => {
      setModeState(nextMode);
      persist(nextMode, selectedCenterId, selectedProvince);
    },
    [persist, selectedCenterId, selectedProvince]
  );

  const setSelectedCenterId = useCallback(
    (id: string) => {
      setCenterIdState(id);
      persist(mode, id, selectedProvince);
    },
    [mode, persist, selectedProvince]
  );

  const setSelectedProvince = useCallback(
    (prov: string) => {
      setProvinceState(prov);
      persist(mode, selectedCenterId, prov);
    },
    [mode, persist, selectedCenterId]
  );

  const resetToAdmin = useCallback(() => {
    setModeState('admin');
    persist('admin', selectedCenterId, selectedProvince);
  }, [persist, selectedCenterId, selectedProvince]);

  const effectiveProfile = useMemo<UserProfile | null>(() => {
    if (!realProfile) return null;
    if (!enabled || mode === 'admin') {
      return realProfile;
    }

    if (mode === 'subadmin') {
      const prov = selectedProvince || provinces[0] || 'กรุงเทพมหานคร';
      return {
        ...realProfile,
        role: 'subadmin',
        province: prov,
        district: null,
        subdistrict: null,
        name: `สำนักงานยุติธรรมจังหวัด (${prov})`,
        can_manage_registry: false,
        central_group: null,
        trainingViewMode: 'subadmin',
      };
    }

    const targetCenter = centers.find((c) => c.id === selectedCenterId) || centers[0];
    if (!targetCenter) return realProfile;

    return {
      ...targetCenter,
      role: 'user',
      can_manage_registry: false,
      central_group: null,
      trainingViewMode: mode,
      trainingMemberRole: mode === 'president' ? 'ประธานคณะทำงาน' : 'คณะทำงาน',
      trainingReporterName: mode === 'president' ? 'นายสมชาย ใจดี' : 'นายสมศักดิ์ มั่นคง',
    };
  }, [realProfile, enabled, mode, selectedProvince, provinces, centers, selectedCenterId]);

  return {
    effectiveProfile,
    trainingSim: {
      enabled,
      mode,
      centers,
      provinces,
      selectedCenterId: selectedCenterId || centers[0]?.id || '',
      selectedProvince: selectedProvince || provinces[0] || '',
      setMode,
      setSelectedCenterId,
      setSelectedProvince,
      resetToAdmin,
    },
  };
}
