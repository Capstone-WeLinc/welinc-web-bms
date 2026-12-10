import { useMemo } from 'react';
import { ChevronRight, Menu } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';
import { getNavItems, getRoleDashboard, getRoleProfile } from '../lib/auth';
import type { NavEntry } from '../lib/auth';
import NotificationBell from './shared/NotificationBell';
import SystemSwitcher from './shared/SystemSwitcher';
import AccountMenu from './shared/AccountMenu';
import { useAuthStore } from '../store/authStore';
import { canSwitchSystem } from '../lib/session/switchSystem';

type Crumb = { group: string; label: string };

// The group is the sidebar section that holds the page; pages outside a section fall back to "BMS".
function breadcrumbForPath(pathname: string, entries: NavEntry[], profilePath: string): Crumb {
  if (pathname === profilePath) return { group: 'Account', label: 'Profile' };

  for (const entry of entries) {
    if ('type' in entry && entry.type === 'section') {
      const item = entry.items.find((child) => child.path === pathname);
      if (item) return { group: entry.label, label: item.label };
    } else if ('path' in entry && entry.path === pathname) {
      return { group: 'BMS', label: entry.label };
    }
  }

  const segment = pathname.split('/').filter(Boolean).pop() ?? 'dashboard';
  const label = segment
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return { group: 'BMS', label: label || 'Dashboard' };
}

export default function Navbar({ onMenuClick }: { onMenuClick: () => void }) {
  const { pathname } = useLocation();
  const { user } = useApp();
  const sessionUser = useAuthStore((s) => s.user);
  const role = user?.role ?? null;
  const entries = useMemo(() => getNavItems(role), [role]);
  const { group, label } = breadcrumbForPath(pathname, entries, role ? getRoleProfile(role) : '');

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8 dark:border-slate-800 dark:bg-slate-900">
      {/* Spec bms/0077: below 1280px the sidebar is a drawer, opened here */}
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open menu"
        className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-900 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-[#1a1f6e]/30 xl:hidden dark:text-slate-100 dark:hover:bg-slate-800"
      >
        <Menu aria-hidden="true" className="size-5" />
      </button>
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="text-slate-500 dark:text-slate-400">{group}</li>
          <li aria-hidden="true" className="text-slate-500 dark:text-slate-400">
            <ChevronRight className="size-4" />
          </li>
          <li aria-current="page" className="truncate font-medium text-slate-900 dark:text-slate-100">
            {label}
          </li>
        </ol>
      </nav>

      <NotificationBell />
      {/* Spec bms/0031: the grid button after the bell, as in VRMS's top bar. */}
      {canSwitchSystem(sessionUser) && (
        <SystemSwitcher user={sessionUser} homePath={role ? getRoleDashboard(role) : '/'} />
      )}
      {/* Spec bms/0031: your initials, opening Your profile and Sign out, as in VRMS. */}
      <AccountMenu />
    </header>
  );
}
