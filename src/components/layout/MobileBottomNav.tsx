'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Scale,
  Users,
  HandCoins,
  Menu,
  LogOut,
  Settings,
  ChevronRight,
  Building2,
  FilePlus2,
  CalendarClock,
  FileCheck2,
} from 'lucide-react';
import { NAV_SECTIONS, STAFF_NAV_SECTIONS } from '@/config/navigation';
import { canUserManageRegistry, type UserProfile } from '@/types/domain';
import { formatCenterFullName } from '@/utils/formatters';
import { ModalDialog } from '@/components/ui/ModalDialog';

interface MobileBottomNavProps {
  profile: UserProfile;
  onOpenProfile: () => void;
  onSignOut: () => void;
}

const PRIMARY_TABS = [
  { label: 'หน้าหลัก', href: '/dashboard', icon: LayoutDashboard },
  { label: 'คดี พ.ร.บ.', href: '/dashboard/ems-reports', icon: Scale },
  { label: 'ประชุม', href: '/dashboard/meetings', icon: Users },
  { label: 'กองทุนฯ', href: '/dashboard/justice-fund', icon: HandCoins },
];

const STAFF_TABS = [
  { label: 'ตั้งศูนย์ใหม่', href: '/staff-centers/establishment', icon: FilePlus2 },
  { label: 'ทะเบียนศูนย์', href: '/staff-centers', icon: Building2 },
  { label: 'ต่อวาระ', href: '/staff-centers/extensions', icon: CalendarClock },
  { label: 'การประเมิน', href: '/staff-centers/assessments', icon: FileCheck2 },
];

export function MobileBottomNav({
  profile,
  onOpenProfile,
  onSignOut,
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const canSeeAdmin = profile.role === 'admin' || profile.role === 'subadmin';
  const canSeeRegistry = canUserManageRegistry(profile);
  const isStaffMode = pathname.startsWith('/staff-centers');
  const tabs = isStaffMode ? STAFF_TABS : PRIMARY_TABS;
  const sections = isStaffMode ? STAFF_NAV_SECTIONS : NAV_SECTIONS;

  return (
    <>
      <nav
        aria-label="แถบนำทางมือถือ"
        className="bottom-bar z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1 pt-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active =
              tab.href === '/dashboard' || tab.href === '/staff-centers'
                ? pathname === tab.href
                : pathname.startsWith(tab.href);

            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-center transition ${
                  active ? 'text-blue-600 font-bold' : 'text-slate-500 font-medium hover:text-slate-900'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.5]' : ''}`} aria-hidden="true" />
                <span className="text-[11px] leading-tight">{tab.label}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-slate-600 font-medium hover:text-slate-900"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] leading-tight">เมนูทั้งหมด</span>
          </button>
        </div>
      </nav>

      <ModalDialog
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="เมนูระบบทั้งหมด"
        subtitle={formatCenterFullName(profile)}
        closeOnBackdrop
      >
        <div className="space-y-5">
          {canSeeRegistry && (
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
              <Link href="/dashboard" onClick={() => setDrawerOpen(false)} className={`rounded-xl py-2.5 text-center text-xs font-bold ${!isStaffMode ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'}`}>
                ระบบรายงานผลศูนย์
              </Link>
              <Link href="/staff-centers" onClick={() => setDrawerOpen(false)} className={`rounded-xl py-2.5 text-center text-xs font-bold ${isStaffMode ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'}`}>
                ทะเบียนศูนย์ (เจ้าหน้าที่)
              </Link>
            </div>
          )}

          {sections.map((sec) => {
            const items = sec.items.filter(
              (i) => (!i.adminOrSubadminOnly || canSeeAdmin) && (!i.adminOnly || profile.role === 'admin')
            );
            if (items.length === 0) return null;

            return (
              <div key={sec.heading} className="space-y-2">
                <p className="text-xs font-bold tracking-wide text-slate-400">{sec.heading}</p>
                <div className="grid grid-cols-1 gap-2">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.href === '/dashboard' || item.href === '/staff-centers'
                        ? pathname === item.href
                        : pathname.startsWith(item.href);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setDrawerOpen(false)}
                        className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-900'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                              active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold">{item.label}</p>
                            {item.description && (
                              <p className="truncate text-xs text-slate-500">{item.description}</p>
                            )}
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onOpenProfile();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span>ตั้งค่าศูนย์</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onSignOut();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
