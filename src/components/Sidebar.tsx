import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../contexts/AppContext';
import { useNavigate, useLocation } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { getNavItems, getRoleDashboard } from '../lib/auth';
import type { NavItem, NavSection } from '../lib/auth';
import Navbar from './Navbar';
import LogoMark from './shared/LogoMark';

function isSection(entry: NavItem | NavSection): entry is NavSection {
  return 'type' in entry && entry.type === 'section';
}

const isItemActive = (itemPath: string, pathname: string) =>
  itemPath !== '#' && (pathname === itemPath || pathname.startsWith(itemPath + '/'));

const asideClasses = (collapsed: boolean) =>
  `fixed inset-y-0 left-0 z-40 flex flex-col overflow-hidden bg-[#0f1445] text-white transition-[width] duration-300 ease-out motion-reduce:transition-none ${collapsed ? 'w-16' : 'w-60'}`;
const headerClasses = (collapsed: boolean) =>
  `shrink-0 pt-3 ${collapsed ? 'px-2' : 'px-3'}`;
const navClasses = (collapsed: boolean) =>
  `flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${collapsed ? 'px-2' : 'px-3'}`;
const ROW =
  'flex h-10 w-full shrink-0 items-center rounded-md text-left text-sm font-medium tracking-tight outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white/70';
const ACTIVE = 'bg-white/[0.13] font-semibold text-white';
const IDLE = 'text-white/[0.72] hover:bg-white/[0.08] hover:text-white';

interface NavLinkButtonProps {
  item: NavItem;
  pathname: string;
  collapsed: boolean;
  child?: boolean;
  onClick: (path: string) => void;
}

function NavLinkButton({ item, pathname, collapsed, child = false, onClick }: NavLinkButtonProps) {
  const isActive = isItemActive(item.path, pathname);
  const ItemIcon = item.icon;
  return (
    <button
      type="button"
      onClick={() => onClick(item.path)}
      aria-label={item.label}
      title={collapsed ? item.label : undefined}
      aria-current={isActive ? 'page' : undefined}
      className={`${ROW} ${collapsed ? 'justify-center px-0' : 'gap-3 px-2.5'} ${isActive ? ACTIVE : IDLE}`}
    >
      <ItemIcon aria-hidden="true" className={`shrink-0 ${child ? 'size-4' : 'size-[18px]'}`} strokeWidth={1.9} />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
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
  const groupId = `nav-group-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  // On the narrow rail the group icon stands for its pages, so it shows when one of them is open
  const railActive = collapsed && items.some((item) => isItemActive(item.path, pathname));

  return (
    <section className="min-w-0">
      <button
        type="button"
        onClick={collapsed ? onExpand : onToggle}
        aria-expanded={collapsed ? undefined : expanded}
        aria-controls={collapsed ? undefined : groupId}
        aria-label={`${label} menu`}
        title={collapsed ? label : undefined}
        className={`${ROW} ${collapsed ? 'justify-center px-0' : 'gap-3 px-2.5'} ${railActive ? ACTIVE : IDLE}`}
      >
        <GroupIcon aria-hidden="true" className="size-[18px] shrink-0" strokeWidth={1.9} />
        {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
        {!collapsed && <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />}
      </button>

      {!collapsed && expanded && (
        <ul id={groupId} className="m-0 ml-5 flex list-none flex-col gap-0.5 border-l border-white/[0.16] py-1 pl-2">
          {items.map((item) => (
            <li key={item.label}>
              <NavLinkButton item={item} pathname={pathname} collapsed={false} child onClick={onItemClick} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, sidebarCollapsed, toggleSidebar } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [isNarrowViewport, setIsNarrowViewport] = useState(() => window.matchMedia('(max-width: 1279px)').matches);
  const [menuOpen, setMenuOpen] = useState(false);

  const navEntries = useMemo(() => getNavItems(user?.role ?? null), [user?.role]);
  const brandingRole = user?.role === 'Administrator' ? 'Admin' : user?.role ?? '';
  // Spec bms/0077, as in VMMMS: below 1280px the sidebar is a drawer, always shown in full
  const isSidebarCollapsed = !isNarrowViewport && sidebarCollapsed;

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 1279px)');
    const updateViewport = () => setIsNarrowViewport(mediaQuery.matches);
    updateViewport();
    mediaQuery.addEventListener('change', updateViewport);
    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [isNarrowViewport, location.pathname]);

  // Groups start closed and open on click, each on its own. The one holding the current page is
  // opened, so you can see where you are.
  const activeSection = navEntries.find((entry): entry is NavSection =>
    isSection(entry) && entry.items.some((item) => isItemActive(item.path, location.pathname)),
  )?.label;
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const setOpen = (label: string, open: boolean) => setOpenSections((current) => ({ ...current, [label]: open }));
  useEffect(() => {
    if (activeSection) setOpen(activeSection, true);
  }, [activeSection, location.pathname]);

  const handleNavClick = (path: string) => {
    if (path === '#') return;
    setMenuOpen(false);
    if (/^https?:\/\//.test(path)) {
      window.open(path, '_blank', 'noopener,noreferrer');
      return;
    }
    navigate(path);
  };

  const renderNavigation = (collapsed: boolean) =>
    navEntries.map((entry) =>
      isSection(entry) ? (
        <SidebarGroup
          key={`section-${entry.label}`}
          section={entry}
          expanded={Boolean(openSections[entry.label])}
          collapsed={collapsed}
          pathname={location.pathname}
          onToggle={() => setOpen(entry.label, !openSections[entry.label])}
          onExpand={() => {
            setOpen(entry.label, true);
            if (collapsed) toggleSidebar();
          }}
          onItemClick={handleNavClick}
        />
      ) : (
        <NavLinkButton key={entry.label} item={entry} pathname={location.pathname} collapsed={collapsed} onClick={handleNavClick} />
      ),
    );

  const sidebarBody = (
    <>
        <div className={headerClasses(isSidebarCollapsed)}>
          <button
            type="button"
            data-sidebar-branding
            onClick={() => { if (user?.role) { setMenuOpen(false); navigate(getRoleDashboard(user.role)); } }}
            aria-label={`BMS ${brandingRole} dashboard`}
            title="Go to dashboard"
            className={`flex w-full items-center gap-2.5 rounded-lg px-1 py-1.5 text-left outline-none transition-colors hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/70 ${isSidebarCollapsed ? 'justify-center px-0' : ''}`}
          >
            <span
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#e8b800] text-sm font-bold text-[#0f1445]"
            >
              W
            </span>
            {!isSidebarCollapsed && (
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="truncate text-base font-bold leading-[1.4] text-white">BMS</p>
                <p className="truncate text-xs font-normal leading-[1.4] text-white/[0.72]">{brandingRole}</p>
              </div>
            )}
          </button>
          <hr aria-hidden="true" className="mx-0.5 mt-3.5 border-white/[0.08]" />
        </div>

        <nav aria-label="Main" className={navClasses(isSidebarCollapsed)}>
          {renderNavigation(isSidebarCollapsed)}
        </nav>

        <div className={`relative flex min-h-16 w-full shrink-0 items-center border-t border-white/[0.12] bg-black/15 px-3 py-2.5 ${isSidebarCollapsed ? 'justify-center px-2' : ''}`}>
          {!isSidebarCollapsed && (
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#252a54]">
                <LogoMark className="h-3.5 text-[#f4c400]" />
              </span>
              <span className="truncate text-sm font-semibold text-white">WeLinc Logistics</span>
            </span>
          )}
          {!isNarrowViewport && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isSidebarCollapsed}
              title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white/[0.72] outline-none transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:ring-2 focus-visible:ring-white/70"
            >
              {isSidebarCollapsed ? <PanelLeftOpen aria-hidden="true" className="size-[18px]" /> : <PanelLeftClose aria-hidden="true" className="size-[18px]" />}
            </button>
          )}
        </div>
    </>
  );

  return (
    <div className="flex h-screen min-w-0 overflow-x-hidden bg-slate-100 dark:bg-slate-900">
      {!isNarrowViewport && (
        <>
          <div
            aria-hidden="true"
            data-sidebar-spacer
            className={`shrink-0 transition-[width] duration-300 ease-out motion-reduce:transition-none ${isSidebarCollapsed ? 'w-16' : 'w-60'}`}
          />
          <aside data-sidebar aria-label="BMS navigation" className={asideClasses(isSidebarCollapsed)}>
            {sidebarBody}
          </aside>
        </>
      )}

      <Dialog.Root open={isNarrowViewport && menuOpen} onOpenChange={setMenuOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgba(15,20,69,0.4)]" />
          <Dialog.Content data-sidebar aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[calc(100vw-2rem)] flex-col overflow-hidden bg-[#0f1445] text-white shadow-2xl outline-none [&_[data-sidebar-branding]]:w-[calc(100%-3rem)]">
            <Dialog.Title className="sr-only">BMS navigation</Dialog.Title>
            {sidebarBody}
            <Dialog.Close aria-label="Close menu" className="absolute right-2 top-4 flex size-10 items-center justify-center rounded-lg text-white outline-none hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-white/70">
              <X aria-hidden="true" className="size-5" />
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="relative flex min-w-0 flex-1 flex-col overflow-auto">
        <Navbar onMenuClick={() => setMenuOpen(true)} />
        <div className="flex-1 p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
