'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Settings, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { canUserManageRegistry } from '@/types/domain';
import { DesktopSidebar } from '@/components/layout/DesktopSidebar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { ProfileSettingsModal } from '@/components/layout/ProfileSettingsModal';
import { RlpdLoadingIndicator } from '@/components/ui/RlpdLoadingIndicator';
import { formatCenterFullName } from '@/utils/formatters';

export default function StaffCentersLayout({ children }: { children: React.ReactNode }) {
  const { user, profile, loading, refreshProfile, signOut } = useAuth();
  const router = useRouter();
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [user, loading, router]);

  if (loading || !user || !profile) {
    return <RlpdLoadingIndicator fullScreen message="กำลังโหลดระบบทะเบียนศูนย์ไกล่เกลี่ย..." />;
  }

  if (!canUserManageRegistry(profile)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="max-w-md rounded-3xl border border-rose-200 bg-white p-8 shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-600" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">เฉพาะกลุ่มงานสนับสนุนศูนย์ฯ และผู้ดูแลระบบเท่านั้น</h1>
          <p className="mt-1 text-sm text-slate-600">บัญชีของท่านสามารถเข้าใช้งานได้ในระบบติดตามการรายงานผลของศูนย์ไกล่เกลี่ย</p>
          <Link href={profile.role === 'user' ? '/dashboard' : '/dashboard/tracking'} className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white">
            ไปหน้าติดตามการรายงานผล
          </Link>
        </div>
      </div>
    );
  }

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  return (
    <div className="flex min-h-dvh flex-1 bg-slate-50 text-slate-900 lg:min-h-0 lg:overflow-hidden">
      <DesktopSidebar profile={profile} onOpenProfile={() => setProfileModalOpen(true)} onSignOut={handleSignOut} />
      <div className="flex min-w-0 flex-1 flex-col lg:min-h-0">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1 lg:hidden">
              <img src="/logo-rlpd.png" alt="กรมคุ้มครองสิทธิและเสรีภาพ" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 sm:text-base">{formatCenterFullName(profile)}</p>
              <p className="truncate text-xs text-blue-700 font-semibold">ระบบทะเบียนและประเมินศูนย์ (เจ้าหน้าที่)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            aria-label="ตั้งค่าโปรไฟล์"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <main className="main-scroll-container flex-1 px-4 py-5 pb-28 lg:overflow-y-auto lg:px-8 lg:py-7 lg:pb-10">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
      <MobileBottomNav profile={profile} onOpenProfile={() => setProfileModalOpen(true)} onSignOut={handleSignOut} />
      <ProfileSettingsModal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} profile={profile} onSaved={refreshProfile} />
    </div>
  );
}
