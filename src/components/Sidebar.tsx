import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { getNavItems } from '../lib/auth';
import type { NavItem, NavSection } from '../lib/auth';
import Navbar from './Navbar';
import LogoMark from './shared/LogoMark';

function isSection(entry: NavItem | NavSection): entry is NavSection {
  return 'type' in entry && entry.type === 'section';
}

const isItemActive = (itemPath: string, pathname: string) =>
  itemPath !== '#' && (pathname === itemPath || pathname.startsWith(itemPath + '/'));

const asideClasses = (collapsed: boolean) =>
  `fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden border-r border-white/[0.08] bg-[#0f1445] text-white transition-[width] duration-300 ease-out motion-reduce:transition-none md:flex ${collapsed ? 'w-16' : 'w-60'}`;
const headerClasses = (collapsed: boolean) =>
  `flex h-16 shrink-0 items-center border-b border-white/[0.08] px-3 ${collapsed ? 'justify-center' : 'gap-2.5'}`;
const navClasses =
  'flex min-h-0 flex-1 flex-col space-y-2.5 overflow-y-auto overflow-x-hidden px-2 py-3 [scrollbar-color:rgba(255,255,255,0.18)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/10 hover:[&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar]:w-1.5';
const footerClasses = 'flex min-h-14 shrink-0 items-center border-t border-white/[0.08] bg-black/15 px-3 py-2.5';

interface NavLinkButtonProps {
  item: NavItem;
  pathname: string;
  collapsed: boolean;
  indented?: boolean;
  onClick: (path: string) => void;
}

function NavLinkButton({ item, pathname, collapsed, indented = false, onClick }: NavLinkButtonProps) {
  const isActive = isItemActive(item.path, pathname);
  const ItemIcon = item.icon;
  const widthClass = collapsed
    ? 'mx-auto w-10 justify-center px-0'
    : `w-full justify-start gap-3 px-2.5 ${indented ? 'ml-1.5 w-[calc(100%-0.5rem)]' : ''}`;
  return (
    <button
      type="button"
      onClick={() => onClick(item.path)}
      aria-label={item.label}
      title={collapsed ? item.label : undefined}
      aria-current={isActive ? 'page' : undefined}
      className={`flex h-10 items-center rounded-md text-left text-sm font-medium tracking-tight outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white/70 ${widthClass} ${
        isActive ? 'bg-white/[0.13] font-semibold text-white' : 'text-white/[0.72] hover:bg-white/[0.08] hover:text-white'
      }`}
    >
      <ItemIcon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </button>
  );
}

interface SidebarGroupProps {
  section: NavSection;
  expanded: boolean;
  collapsed: boolean;
  pathname: string;
  onToggle: () => void;
  onExpand: () => void;
  onItemClick: (path: string) => void;
}

function SidebarGroup({ section, expanded, collapsed, pathname, onToggle, onExpand, onItemClick }: SidebarGroupProps) {
  const { label, icon: GroupIcon, items } = section;
  const hasActiveChild = items.some((item) => isItemActive(item.path, pathname));
  const highlighted = expanded || hasActiveChild;
  const groupId = `nav-group-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={collapsed ? onExpand : onToggle}
        aria-expanded={collapsed ? undefined : expanded}
        aria-controls={collapsed ? undefined : groupId}
        aria-label={`${label} menu`}
        title={label}
        className={`relative flex h-10 items-center rounded-md text-left transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
          collapsed ? 'mx-auto w-10 justify-center px-0' : 'w-full justify-between px-2.5'
        } ${
          highlighted ? 'text-white/85' : 'text-white/[0.72] hover:bg-white/[0.08] hover:text-white'
        }`}
      >
        <span className={`flex min-w-0 items-center ${collapsed ? '' : 'gap-2.5'}`}>
          <GroupIcon
            aria-hidden="true"
            className={`h-[18px] w-[18px] shrink-0 transition-colors ${highlighted ? 'text-white/85' : 'text-white/70'}`}
            strokeWidth={2}
          />
          {!collapsed && <span className="select-none truncate text-[10px] font-semibold uppercase tracking-wider text-white/55">{label}</span>}
        </span>

        {collapsed && hasActiveChild && (
          <span aria-hidden="true" className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#e8b800]" />
        )}

        {!collapsed && (
          <ChevronDown
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${expanded ? 'rotate-180 text-white/70' : 'text-white/55'}`}
            strokeWidth={2.2}
          />
        )}
      </button>

      {!collapsed && (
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
                  <NavLinkButton item={item} pathname={pathname} collapsed={false} indented onClick={onItemClick} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, sidebarCollapsed, toggleSidebar } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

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
    setMobileOpen(false);
    if (/^https?:\/\//.test(path)) {
      window.open(path, '_blank', 'noopener,noreferrer');
      return;
    }
    navigate(path);
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [mobileOpen]);

  const renderNavigation = (collapsed: boolean) => {
    let sectionCount = 0;
    return navEntries.map((entry) => {
      if (!isSection(entry)) {
        return (
          <NavLinkButton
            key={entry.label}
            item={entry}
            pathname={location.pathname}
            collapsed={collapsed}
            onClick={handleNavClick}
          />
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
            collapsed={collapsed}
            pathname={location.pathname}
            onToggle={() => setExpandedSection((current) => (current === entry.label ? null : entry.label))}
            onExpand={() => {
              setExpandedSection(entry.label);
              if (collapsed) toggleSidebar();
            }}
            onItemClick={handleNavClick}
          />
        </div>
      );
    });
  };

  return (
    <div className="flex h-screen min-w-0 overflow-x-hidden bg-slate-100 dark:bg-slate-900">
      <div
        aria-hidden="true"
        data-sidebar-spacer
        className={`hidden shrink-0 transition-[width] duration-300 ease-out motion-reduce:transition-none md:block ${sidebarCollapsed ? 'w-16' : 'w-60'}`}
      />

      <aside data-sidebar aria-label="BMS navigation" className={asideClasses(sidebarCollapsed)}>
        <div className={headerClasses(sidebarCollapsed)}>
          <span
            role="img"
            aria-label="WeLinc Logistics"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e8b800] text-sm font-bold text-[#0f1445]"
          >
            W
          </span>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-5 text-white">WeLinc Logistics</p>
              <p className="mt-0.5 truncate text-[10px] font-medium leading-3 text-white/55">Booking Management (BMS)</p>
            </div>
          )}
        </div>

        <nav className={navClasses}>
          {renderNavigation(sidebarCollapsed)}
        </nav>

        <div className={`${footerClasses} ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between'}`}>
          {!sidebarCollapsed && (
            <span className="flex min-w-0 flex-1 items-center gap-2.5">
              <span aria-hidden="true" className="flex size-[26px] shrink-0 items-center justify-center rounded-md bg-white/[0.12]">
                <LogoMark className="h-2.5 text-[#e8b800]" />
              </span>
              <span className="truncate text-[13px] font-semibold leading-[1.45] text-white/[0.72]">WeLinc Logistics</span>
            </span>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white/[0.72] outline-none transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/70"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen aria-hidden="true" className="size-[18px]" />
            ) : (
              <PanelLeftClose aria-hidden="true" className="size-[18px]" />
            )}
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="presentation">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="absolute inset-0 bg-slate-950/40"
          />
          <aside role="dialog" aria-modal="true" aria-label="BMS navigation" className="absolute inset-y-0 left-0 flex w-72 max-w-[calc(100vw-2rem)] flex-col overflow-hidden border-r border-white/[0.08] bg-[#0f1445] text-white shadow-2xl">
            <div className={headerClasses(false)}>
              <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e8b800] text-sm font-bold text-[#0f1445]">W</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold leading-5 text-white">WeLinc Logistics</p>
                <p className="mt-0.5 truncate text-[10px] font-medium leading-3 text-white/55">Booking Management (BMS)</p>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
                className="flex size-10 shrink-0 items-center justify-center rounded-lg text-white outline-none hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <nav aria-label="Main" className="flex min-h-full flex-col space-y-2.5 px-2 py-3">
                {renderNavigation(false)}
              </nav>
            </div>
            <div className={`${footerClasses} justify-start gap-2.5`}>
              <span aria-hidden="true" className="flex size-[26px] shrink-0 items-center justify-center rounded-md bg-white/[0.12]">
                <LogoMark className="h-2.5 text-[#e8b800]" />
              </span>
              <span className="truncate text-[13px] font-semibold leading-[1.45] text-white/[0.72]">WeLinc Logistics</span>
            </div>
          </aside>
        </div>
      )}

      <div className="relative flex min-w-0 flex-1 flex-col overflow-auto">
        <Navbar onMenuClick={() => setMobileOpen(true)} />
        <div className="flex-1 p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
