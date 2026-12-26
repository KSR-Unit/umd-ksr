'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut, Settings } from 'lucide-react';
import { NAV_SECTIONS, STAFF_NAV_SECTIONS } from '@/config/navigation';
import { canUserManageRegistry, type UserProfile } from '@/types/domain';
import { formatCenterFullName } from '@/utils/formatters';
import { toDisplayImageUrl } from '@/utils/imageUrl';

interface DesktopSidebarProps {
  profile: UserProfile;
  onOpenProfile: () => void;
  onSignOut: () => void;
}

function getRoleBadge(profile: UserProfile) {
  if (profile.role === 'user') {
    return { text: 'ศูนย์ไกล่เกลี่ยภาคประชาชน', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
  }
  if (profile.role === 'subadmin') {
    return { text: 'เจ้าหน้าที่จังหวัด (สยจ.)', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  const isSuper =
    !profile.central_group ||
    profile.unit_code === 'ADMIN' ||
    String(profile.name || '').includes('Super Admin') ||
    String(profile.name || '').includes('ผู้ดูแลระบบสูงสุด');
  if (isSuper) {
    return { text: 'ผู้ดูแลระบบสูงสุด', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  return { text: 'เจ้าหน้าที่ส่วนกลาง', cls: 'bg-blue-50 text-blue-800 border-blue-200' };
}

export function DesktopSidebar({ profile, onOpenProfile, onSignOut }: DesktopSidebarProps) {
  const pathname = usePathname();
  const canSeeAdmin = profile.role === 'admin' || profile.role === 'subadmin';
  const canSeeRegistry = canUserManageRegistry(profile);
  const isStaffMode = pathname.startsWith('/staff-centers');
  const sections = isStaffMode ? STAFF_NAV_SECTIONS : NAV_SECTIONS;
  const baseBadge = getRoleBadge(profile);
  const badge = profile.trainingMemberRole
    ? { ...baseBadge, text: `ศูนย์ไกล่เกลี่ยฯ (${profile.trainingMemberRole})` }
    : baseBadge;

  return (
    <aside className="hidden w-72 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex lg:h-full lg:min-h-0">
      <div className="flex h-18 items-center gap-3 border-b border-slate-100 px-5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <img
            src={isStaffMode ? '/logo-rlpd.png' : '/logo-center.png'}
            alt={isStaffMode ? 'กรมคุ้มครองสิทธิและเสรีภาพ' : 'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน'}
            className="h-full w-full object-contain"
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-900">
            {isStaffMode ? 'ทะเบียนศูนย์ (เจ้าหน้าที่)' : 'ระบบรายงานผลการดำเนินงาน'}
          </p>
          <p className="truncate text-xs text-slate-500">
            {isStaffMode ? 'กรมคุ้มครองสิทธิและเสรีภาพ' : 'ศูนย์ไกล่เกลี่ยข้อพิพาทภาคประชาชน'}
          </p>
        </div>
      </div>

      {canSeeRegistry && (
        <div className="border-b border-slate-100 px-4 py-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <Link
              href="/dashboard"
              className={`rounded-lg px-2 py-2 text-center text-xs font-bold transition ${
                !isStaffMode ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              รายงานผลศูนย์
            </Link>
            <Link
              href="/staff-centers"
              className={`rounded-lg px-2 py-2 text-center text-xs font-bold transition ${
                isStaffMode ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทะเบียนศูนย์ฯ
            </Link>
          </div>
        </div>
      )}

      <nav aria-label="เมนูหลัก" className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {sections.map((section) => {
          const visibleItems = section.items.filter(
            (it) => (!it.adminOrSubadminOnly || canSeeAdmin) && (!it.adminOnly || profile.role === 'admin')
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={section.heading}>
              <p className="mb-1.5 px-3 text-xs font-bold tracking-wide text-slate-400">
                {section.heading}
              </p>
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/dashboard' || item.href === '/staff-centers'
                      ? pathname === item.href
                      : pathname.startsWith(item.href);

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                        className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Icon
                          className={`h-4.5 w-4.5 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-3 flex items-start gap-2.5">
          {profile.avatar_url && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={toDisplayImageUrl(profile.avatar_url, 'w160')}
              alt={profile.name || 'รูปโปรไฟล์'}
              className="mt-0.5 h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover"
            />
          )}
          <div className="min-w-0">
            <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
              {badge.text}
            </span>
            <p className="mt-1.5 line-clamp-2 text-sm font-bold text-slate-900">
              {formatCenterFullName(profile)}
            </p>
            <p className="text-xs text-slate-500">รหัส: {profile.unit_code}</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            <span>โปรไฟล์</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>ออกระบบ</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
