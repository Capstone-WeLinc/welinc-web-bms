import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { getNavItems } from '../lib/auth';
import type { NavItem, NavSection } from '../lib/auth';
import Navbar from './Navbar';
import LogoMark from './shared/LogoMark';

function isSection(entry: NavItem | NavSection): entry is NavSection {
  return 'type' in entry && entry.type === 'section';
}

const isItemActive = (itemPath: string, pathname: string) =>
  itemPath !== '#' && (pathname === itemPath || pathname.startsWith(itemPath + '/'));

// Sizes, colors and hover behavior follow the VMMS sidebar (welinc-web-vmms Sidebar.tsx), spec bms/0027.
const asideClasses =
  'group fixed inset-y-0 left-0 z-40 flex w-16 flex-col overflow-hidden border-r border-white/[0.08] bg-[#0f1445] text-white transition-[width,box-shadow] duration-300 ease-out hover:w-60';
const headerClasses =
  'flex h-16 shrink-0 items-center gap-0 border-b border-white/[0.08] px-3 transition-all duration-300 group-hover:gap-2.5';
const labelRevealClasses =
  'max-w-0 min-w-0 translate-x-2 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 ease-out group-hover:max-w-[160px] group-hover:translate-x-0 group-hover:opacity-100';
const navClasses =
  'flex min-h-0 flex-1 flex-col space-y-2.5 overflow-y-auto overflow-x-hidden px-2 py-3 [scrollbar-color:rgba(255,255,255,0.18)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/10 hover:[&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar]:w-1.5';
const footerClasses =
  'flex min-h-14 shrink-0 items-center justify-center gap-0 border-t border-white/[0.08] bg-black/15 px-3 py-2.5 transition-all duration-300 group-hover:justify-start group-hover:gap-2.5';

const navLinkClass = (isActive: boolean, indented: boolean) => {
  const base = `mx-auto flex h-10 w-10 items-center justify-center gap-0 rounded-md text-left text-sm font-medium tracking-tight outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white/70 group-hover:justify-start group-hover:gap-3 group-hover:px-3 ${
    indented ? 'group-hover:ml-1.5 group-hover:mr-0 group-hover:w-[calc(100%-0.5rem)]' : 'group-hover:mx-0 group-hover:w-full'
  }`;
  return isActive
    ? `${base} bg-white/[0.13] font-semibold text-white`
    : `${base} text-white/[0.72] hover:bg-white/[0.08] hover:text-white`;
};

interface NavLinkButtonProps {
  item: NavItem;
  pathname: string;
  indented?: boolean;
  onClick: (path: string) => void;
}

function NavLinkButton({ item, pathname, indented = false, onClick }: NavLinkButtonProps) {
  const isActive = isItemActive(item.path, pathname);
  const ItemIcon = item.icon;
  return (
    <button
      type="button"
      onClick={() => onClick(item.path)}
      aria-label={item.label}
      title={item.label}
      aria-current={isActive ? 'page' : undefined}
      className={navLinkClass(isActive, indented)}
    >
      {/* 24px: VMMS writes h-4.5 w-4.5, which its Tailwind 3 doesn't generate, so its icons show at lucide's default 24px. */}
      <ItemIcon aria-hidden="true" className="h-6 w-6 shrink-0" strokeWidth={1.9} />
      <span className={labelRevealClasses}>{item.label}</span>
    </button>
  );
}

interface SidebarGroupProps {
  section: NavSection;
  expanded: boolean;
  pathname: string;
  onToggle: () => void;
  onItemClick: (path: string) => void;
}

function SidebarGroup({ section, expanded, pathname, onToggle, onItemClick }: SidebarGroupProps) {
  const { label, icon: GroupIcon, items } = section;
  const hasActiveChild = items.some((item) => isItemActive(item.path, pathname));
  const highlighted = expanded || hasActiveChild;
  const groupId = `nav-group-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={groupId}
        aria-label={`${label} menu`}
        title={label}
        className={`group/header relative mx-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-md text-left transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 group-hover:mx-0 group-hover:h-auto group-hover:w-full group-hover:justify-between group-hover:px-2.5 group-hover:py-1.5 ${
          highlighted ? 'text-white/85' : 'text-white/[0.72] hover:bg-white/[0.08] hover:text-white'
        }`}
      >
        <span className="flex min-w-0 items-center gap-0 group-hover:gap-2.5">
          <GroupIcon
            aria-hidden="true"
            className={`h-6 w-6 shrink-0 transition-colors ${highlighted ? 'text-white/85' : 'text-white/70 group-hover/header:text-white'}`}
            strokeWidth={2}
          />
          <span className="hidden select-none truncate text-[10px] font-semibold uppercase tracking-wider text-white/55 group-hover:inline">
            {label}
          </span>
        </span>

        {/* Shows on the collapsed rail which closed group holds the current page. */}
        {hasActiveChild && !expanded && (
          <span aria-hidden="true" className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#e8b800] group-hover:hidden" />
        )}

        <ChevronDown
          aria-hidden="true"
          className={`hidden h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:inline ${
            expanded ? 'rotate-0 text-white/70' : '-rotate-90 text-white/55 group-hover/header:text-white'
          }`}
          strokeWidth={2.2}
        />
      </button>

      <div
        id={groupId}
        className={`grid transition-[grid-template-rows,opacity] duration-[250ms] ease-in-out ${
          expanded ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <ul className="m-0 list-none space-y-0.5 p-0 pt-0.5">
            {items.map((item) => (
              <li key={item.label}>
                <NavLinkButton item={item} pathname={pathname} indented onClick={onItemClick} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const navEntries = useMemo(() => getNavItems(user?.role ?? null), [user?.role]);

  const findActiveSection = useCallback(
    (pathname: string) =>
      navEntries.find((entry): entry is NavSection =>
        isSection(entry) && entry.items.some((item) => isItemActive(item.path, pathname)),
      )?.label ?? null,
    [navEntries],
  );

  // Only one group is open at a time, starting with the one that holds the current page.
  const [expandedSection, setExpandedSection] = useState<string | null>(() => findActiveSection(location.pathname));

  // Open the matching group when the page changes; manual toggles are kept until then.
  const lastPathRef = useRef(location.pathname);
  useEffect(() => {
    if (lastPathRef.current === location.pathname) return;
    lastPathRef.current = location.pathname;
    const active = findActiveSection(location.pathname);
    if (active) setExpandedSection(active);
  }, [location.pathname, findActiveSection]);

  const handleNavClick = (path: string) => {
    if (path === '#') return;
    if (/^https?:\/\//.test(path)) {
      window.open(path, '_blank', 'noopener,noreferrer');
      return;
    }
    navigate(path);
  };

  let sectionCount = 0;

  return (
    // overflow-x-hidden prevents horizontal scroll on the whole layout
    <div className="flex h-screen overflow-x-hidden bg-slate-100 dark:bg-slate-900">

      {/* Keeps room for the collapsed sidebar, so the page never sits under it. */}
      <div aria-hidden="true" className="w-16 flex-shrink-0" />

      {/* Fixed to the left edge; expanding on hover floats over the page instead of pushing it. */}
      <aside data-sidebar className={asideClasses}>
        <div className={headerClasses}>
          <span
            role="img"
            aria-label="WeLinc Logistics"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e8b800] text-sm font-bold text-[#0f1445]"
          >
            W
          </span>
          <div className={labelRevealClasses}>
            <p className="text-sm font-bold leading-5 text-white">WeLinc Logistics</p>
            <p className="mt-0.5 text-[10px] font-medium leading-3 text-white/55">Booking Management (BMS)</p>
          </div>
        </div>

        <nav className={navClasses}>
          {navEntries.map((entry) => {
            if (!isSection(entry)) {
              return (
                <NavLinkButton key={entry.label} item={entry} pathname={location.pathname} onClick={handleNavClick} />
              );
            }

            const showSeparator = sectionCount > 0;
            sectionCount += 1;
            return (
              <div key={`section-${entry.label}`}>
                {showSeparator && <div aria-hidden="true" className="mx-2 my-1 border-t border-white/[0.08]" />}
                <SidebarGroup
                  section={entry}
                  expanded={expandedSection === entry.label}
                  pathname={location.pathname}
                  onToggle={() => setExpandedSection((current) => (current === entry.label ? null : entry.label))}
                  onItemClick={handleNavClick}
                />
              </div>
            );
          })}
        </nav>

        {/* Spec bms/0031, as VRMS's SidebarFooter: a darker strip with the WeLinc mark and "WeLinc
            Logistics". Profile, Sign out and the launcher moved to the top bar. */}
        <div className={footerClasses}>
          <span aria-hidden="true" className="flex size-[26px] shrink-0 items-center justify-center rounded-md bg-white/[0.12]">
            <LogoMark className="h-2.5 text-[#e8b800]" />
          </span>
          {/* VRMS's size here: its `text-small` (13px, line height 1.45), semibold. Inter is the app font. */}
          <span className={`${labelRevealClasses} text-[13px] font-semibold leading-[1.45] text-white/[0.72]`}>WeLinc Logistics</span>
        </div>
      </aside>

      {/* Main content, under the top bar with the breadcrumb and the notification bell.
          `relative` keeps absolutely positioned content (e.g. screen-reader-only text) inside this
          scroll area; without it such text escaped to the window and added a second scroll bar (spec bms/0024). */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-auto">
        <Navbar />
        <div className="flex-1 p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
