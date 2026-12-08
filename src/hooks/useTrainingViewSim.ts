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

const STORAGE_KEY = 'umd_training_view_sim_v3';

export function useTrainingViewSim(realProfile: UserProfile | null): {
  effectiveProfile: UserProfile | null;
  trainingSim: TrainingViewSimController;
} {
  const enabled = Boolean(isTrainingEnv() && realProfile?.role === 'admin');
  const [mode, setModeState] = useState<TrainingViewMode>('admin');
  const [presidentProfile, setPresidentProfile] = useState<UserProfile | null>(null);
  const [memberProfile, setMemberProfile] = useState<UserProfile | null>(null);
  const [provinces, setProvinces] = useState<string[]>([]);
  const [selectedProvince, setProvinceState] = useState<string>('');

  useEffect(() => {
    if (!enabled) return;
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.mode) setModeState(parsed.mode);
        if (parsed.province) setProvinceState(parsed.province);
      }
    } catch {
      // ignore
    }
  }, [enabled]);

  const persist = useCallback((nextMode: TrainingViewMode, nextProv: string) => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ mode: nextMode, province: nextProv }));
    } catch {
      // ignore
    }
  }, []);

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
        setPresidentProfile(json.presidentProfile || null);
        setMemberProfile(json.memberProfile || null);
        const loadedProvinces: string[] = json.provinces || [];
        setProvinces(loadedProvinces);
        setProvinceState((prev) => prev || loadedProvinces[0] || 'กรุงเทพมหานคร');
      } catch {
        // ignore
      }
    });
    return () => {
      active = false;
    };
  }, [enabled]);

  const setMode = useCallback(
    (nextMode: TrainingViewMode) => {
      setModeState(nextMode);
      persist(nextMode, selectedProvince);
    },
    [persist, selectedProvince]
  );

  const setSelectedProvince = useCallback(
    (prov: string) => {
      setProvinceState(prov);
      persist(mode, prov);
    },
    [mode, persist]
  );

  const resetToAdmin = useCallback(() => {
    setModeState('admin');
    persist('admin', selectedProvince);
  }, [persist, selectedProvince]);

  const effectiveProfile = useMemo<UserProfile | null>(() => {
    if (!realProfile) return null;
    if (!enabled || mode === 'admin') return realProfile;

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

    const base = mode === 'president' ? presidentProfile : memberProfile;
    if (!base) return realProfile;

    return {
      ...base,
      role: 'user',
      can_manage_registry: false,
      central_group: null,
      trainingViewMode: mode,
      trainingMemberRole: mode === 'president' ? 'ประธานคณะทำงาน' : 'คณะทำงานและเหรัญญิก',
      trainingReporterName: mode === 'president' ? 'นายสมชาย ใจดี' : 'นายสมศักดิ์ มั่นคง',
    };
  }, [realProfile, enabled, mode, selectedProvince, provinces, presidentProfile, memberProfile]);

  return {
    effectiveProfile,
    trainingSim: {
      enabled,
      mode,
      centers: [],
      provinces,
      selectedCenterId: '',
      selectedProvince: selectedProvince || provinces[0] || '',
      setMode,
      setSelectedCenterId: () => {},
      setSelectedProvince,
      resetToAdmin,
    },
  };
}
