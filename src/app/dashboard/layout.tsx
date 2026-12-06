'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Maximize2, Settings } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { DesktopSidebar } from '@/components/layout/DesktopSidebar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { ProfileSettingsModal } from '@/components/layout/ProfileSettingsModal';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { formatCenterFullName } from '@/utils/formatters';
import { isTrainingEnv } from '@/utils/env';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile, profileError, loading, refreshProfile, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [inIframe, setInIframe] = useState(false);

  useEffect(() => {
    try {
      setInIframe(window.self !== window.top);
    } catch {
      setInIframe(true);
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [user, loading, router]);

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  if (loading || !user) {
    return <RlpdLoadingIndicator fullScreen message="กำลังโหลดข้อมูลศูนย์ไกล่เกลี่ย..." />;
  }

  if (!profile) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="max-w-md space-y-4 rounded-3xl border border-amber-200 bg-white p-7 shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">เตรียมความพร้อมบัญชีผู้ใช้งาน</h1>
          <p className="text-sm text-slate-600">{profileError || 'ยังไม่พบข้อมูลโปรไฟล์ในฐานข้อมูลนี้'}</p>
          <div className="flex justify-center gap-2.5">
            <button type="button" onClick={refreshProfile} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white">ลองโหลดอีกครั้ง</button>
            <button type="button" onClick={handleSignOut} className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700">ออกจากระบบ</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex min-h-dvh bg-slate-50 text-slate-900 lg:overflow-hidden ${isTrainingEnv() ? 'lg:h-[calc(100dvh-33px)]' : 'lg:h-dvh'}`}>
      <DesktopSidebar
        profile={profile}
        onOpenProfile={() => setProfileModalOpen(true)}
        onSignOut={handleSignOut}
      />

      <div className="flex min-w-0 flex-1 flex-col lg:overflow-hidden">
        {/* แถบหัวบนมือถือและแท็บเล็ต */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1 lg:hidden">
              <img src="/logo-center.png" alt="ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {pathname === '/dashboard/committee'
                  ? 'ผังโครงสร้างคณะทำงานบริหารประจำศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน'
                  : formatCenterFullName(profile)}
              </p>
              <p className="truncate text-xs text-slate-500">
                {pathname === '/dashboard/committee'
                  ? `${formatCenterFullName(profile)} (${profile.unit_code || '-'})`
                  : `รหัส: ${profile.unit_code}`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {inIframe && (
              <a
                href="https://umd-ksr.vercel.app/dashboard"
                target="_top"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
              >
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ขยายเต็มจอ</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              aria-label="ตั้งค่าข้อมูลติดต่อของศูนย์"
              className="icon-button flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Settings className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="flex-1 lg:overflow-y-auto">
          <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pb-10">
            {children}
          </main>
        </div>
      </div>

      <MobileBottomNav
        profile={profile}
        onOpenProfile={() => setProfileModalOpen(true)}
        onSignOut={handleSignOut}
      />

      <ProfileSettingsModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        profile={profile}
        onSaved={refreshProfile}
      />
    </div>
  );
}
