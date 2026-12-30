'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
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
  const loadedUserIdRef = useRef<string | null>(null);
  const loadingProfileRef = useRef<Promise<void> | null>(null);

  const commitProfile = useCallback((next: UserProfile | null) => {
    setProfile((prev) => {
      if (prev === next) return prev;
      if (prev && next && JSON.stringify(prev) === JSON.stringify(next)) return prev;
      return next;
    });
  }, []);

  const loadProfile = useCallback(async (uid: string, accessToken?: string) => {
    setProfileError(null);
    const { data, error } = await supabase
      .from('app_user_profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (!error && data) {
      loadedUserIdRef.current = uid;
      commitProfile(data as UserProfile);
      return;
    }

    if (error && error.code === 'PGRST205') {
      loadedUserIdRef.current = null;
      commitProfile(null);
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
          loadedUserIdRef.current = uid;
          commitProfile(json.profile as UserProfile);
          return;
        }
        setProfileError(json.error || 'ยังไม่พบข้อมูลโปรไฟล์ในฐานข้อมูลฝึกอบรม');
      } catch {
        setProfileError('ไม่สามารถซิงก์โปรไฟล์ห้องฝึกอบรมได้');
      }
      loadedUserIdRef.current = null;
      commitProfile(null);
      return;
    }

    loadedUserIdRef.current = null;
    commitProfile(null);
    setProfileError(error?.message || 'ไม่พบข้อมูลโปรไฟล์ผู้ใช้งานในระบบ');
  }, [commitProfile]);

  const refreshProfile = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      await loadProfile(data.session.user.id, data.session.access_token);
    }
  }, [loadProfile]);

  useEffect(() => {
    let active = true;

    const ensureProfileForUser = async (currentUser: User | null, accessToken?: string) => {
      if (!active) return;
      setUser((prev) => (prev?.id === currentUser?.id ? prev : currentUser));
      if (!currentUser) {
        loadedUserIdRef.current = null;
        commitProfile(null);
        setProfileError(null);
        if (active) setLoading(false);
        return;
      }
      // หากโหลดโปรไฟล์ของผู้ใช้คนเดิมเรียบร้อยแล้ว (เช่น สลับแท็บเบราว์เซอร์แล้วกลับมา หรือ Token Refresh)
      // ไม่ต้องยิง Query ซ้ำและไม่เปลี่ยน object reference เพื่อไม่ให้หน้าหรือ Modal ที่เปิดอยู่รีโหลดใหม่
      if (loadedUserIdRef.current === currentUser.id) {
        if (active) setLoading(false);
        return;
      }
      if (!loadingProfileRef.current) {
        loadingProfileRef.current = loadProfile(currentUser.id, accessToken).finally(() => {
          loadingProfileRef.current = null;
        });
      }
      await loadingProfileRef.current;
      if (active) setLoading(false);
    };

    supabase.auth.getSession().then(async ({ data: { session } }) => {
      await ensureProfileForUser(session?.user ?? null, session?.access_token);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!active) return;
      if (event === 'TOKEN_REFRESHED' && session?.user && loadedUserIdRef.current === session.user.id) {
        return;
      }
      await ensureProfileForUser(session?.user ?? null, session?.access_token);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadProfile, commitProfile]);

  const signOut = useCallback(async () => {
    try {
      sessionStorage.removeItem('umd_training_view_sim_v1');
    } catch {
      // ignore
    }
    await supabase.auth.signOut();
    loadedUserIdRef.current = null;
    setUser(null);
    commitProfile(null);
    setProfileError(null);
  }, [commitProfile]);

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
