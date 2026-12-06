'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { UserProfile } from '@/types/domain';
import { isTrainingEnv } from '@/utils/env';
import { useTrainingViewSim, type TrainingViewSimController } from '@/hooks/useTrainingViewSim';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  realProfile: UserProfile | null;
  trainingSim: TrainingViewSimController;
  profileError: string | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const DEFAULT_SIM: TrainingViewSimController = {
  enabled: false,
  mode: 'admin',
  centers: [],
  provinces: [],
  selectedCenterId: '',
  selectedProvince: '',
  setMode: () => {},
  setSelectedCenterId: () => {},
  setSelectedProvince: () => {},
  resetToAdmin: () => {},
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  realProfile: null,
  trainingSim: DEFAULT_SIM,
  profileError: null,
  loading: true,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (uid: string, accessToken?: string) => {
    setProfileError(null);
    const { data, error } = await supabase
      .from('app_user_profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (!error && data) {
      setProfile(data as UserProfile);
      return;
    }

    if (error && error.code === 'PGRST205') {
      setProfile(null);
      setProfileError('ยังไม่ได้สร้างตารางของระบบ UMD ในฐานข้อมูลฝึกอบรมนี้ กรุณารันไฟล์ SQL ตั้งค่าครั้งแรก');
      return;
    }

    if (isTrainingEnv() && accessToken) {
      try {
        const res = await fetch('/api/auth/ensure-training-profile', {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const json = await res.json();
        if (res.ok && json.profile) {
          setProfile(json.profile as UserProfile);
          return;
        }
        setProfileError(json.error || 'ยังไม่พบข้อมูลโปรไฟล์ในฐานข้อมูลฝึกอบรม');
      } catch {
        setProfileError('ไม่สามารถซิงก์โปรไฟล์ห้องฝึกอบรมได้');
      }
      setProfile(null);
      return;
    }

    setProfile(null);
    setProfileError(error?.message || 'ไม่พบข้อมูลโปรไฟล์ผู้ใช้งานในระบบ');
  }, []);

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      await loadProfile(data.session.user.id, data.session.access_token);
    }
  }, [loadProfile]);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!active) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        await loadProfile(currentUser.id, session?.access_token);
      }
      if (active) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!active) return;
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        await loadProfile(currentUser.id, session?.access_token);
      } else {
        setProfile(null);
        setProfileError(null);
      }
      if (active) setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signOut = useCallback(async () => {
    try {
      sessionStorage.removeItem('umd_training_view_sim_v1');
    } catch {
      // ignore
    }
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
    setProfileError(null);
  }, []);

  const { effectiveProfile, trainingSim } = useTrainingViewSim(profile);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile: effectiveProfile,
        realProfile: profile,
        trainingSim,
        profileError,
        loading,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
