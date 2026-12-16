import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as Popover from '@radix-ui/react-popover';
import * as Dialog from '@radix-ui/react-dialog';
import { Bell, BellRing, CheckCheck, Settings, TriangleAlert, X } from 'lucide-react';
import { toast } from '../../lib/toast';
import { useApp } from '../../contexts/AppContext';
import { api } from '../../lib/api';
import { notificationPath } from '../../lib/notification-link';
import { desktopNotificationState, showDesktopNotification } from '../../lib/desktopPopups';
import NotificationSettings from './NotificationSettings';

/**
 * The bell (spec bms/0021), laid out like the VRMS bell (spec bms/0027 section 3, after VRMS spec 0031): a 40px
 * round button with a navy count badge, and a panel that drops from it (a full height sheet below
 * 640px) with Unread and All, an unread dot per row, and Mark all read.
 *
 * The backend writes a notification when something happens and keeps who has read it, so read state
 * follows the person to any browser. This only shows them: it asks GET /notifications every 15
 * seconds while the tab is visible, and on focus. That list is the newest 40, so Unread and All
 * and "Show more" work on it here in the browser.
 */
type Notification = {
  id: string;
  kind: string;
  title: string;
  message: string;
  href: string | null;
  createdAt: string;
  read: boolean;
  bookingUuid?: string | null;
  bookingNo?: string | null;
};
type NotificationPage = { items: Notification[]; unread: number };
type Filter = 'unread' | 'all';

const REFRESH_MS = 15_000;
const PAGE_SIZE = 20;

// VRMS's design tokens (welinc-web-vrms/src/index.css), so the panel matches without loading its theme.
const T = {
  foreground: 'text-[#0f172a]',
  muted: 'text-[#5b6779]',
  mutedStrong: 'text-[#475569]',
  primary: 'text-[#1a1f6e]',
  accentHover: 'hover:bg-[#eef1f6]',
  divider: 'border-[#eef1f6]',
  ring: 'outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]',
  pop: 'shadow-[0_0_0_1px_rgba(15,20,69,0.08),0_12px_32px_rgba(15,20,69,0.18)]',
  dialog: 'shadow-[0_0_0_1px_rgba(15,20,69,0.08),0_24px_60px_rgba(15,20,69,0.24)]',
  segment: 'shadow-[0_0_0_1px_rgba(15,20,69,0.12),0_1px_2px_rgba(15,20,69,0.1)]',
};
const BUTTON_BASE = `inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50 ${T.ring} focus-visible:ring-offset-2`;
const GHOST_BUTTON = `${BUTTON_BASE} ${T.foreground} ${T.accentHover} has-[>svg]:px-2.5`;
const OUTLINE_BUTTON = `${BUTTON_BASE} border border-[#e2e8f0] bg-white ${T.foreground} ${T.accentHover}`;

/** VRMS's wording: "just now", "5 minutes ago", "2 days ago", then the date after a week. */
function formatRelativeTime(value: string, now = Date.now()) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const minutes = Math.floor((now - date.getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return days === 1 ? '1 day ago' : `${days} days ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function useWide() {
  const query = '(min-width: 640px)';
  const [wide, setWide] = useState(() => typeof window === 'undefined' || window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setWide(list.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, []);
  return wide;
}

function LoadingRows() {
  return (
    <ul aria-hidden="true" className="flex flex-col">
      {[0, 1, 2].map((n) => (
        <li key={n} className={`flex gap-3 border-b ${T.divider} px-4 py-3 last:border-b-0`}>
          <span className="mt-2 size-2 animate-pulse rounded-full bg-[#f1f5f9]" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="h-6 w-40 animate-pulse rounded-md bg-[#f1f5f9]" />
            <span className="h-4 w-56 animate-pulse rounded-md bg-[#f1f5f9]" />
            <span className="h-4 w-full animate-pulse rounded-md bg-[#f1f5f9]" />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Empty({ filter }: { filter: Filter }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span aria-hidden="true" className={`flex size-10 items-center justify-center rounded-xl bg-[#eef0f8] ${T.primary}`}>
        <BellRing className="size-5" />
      </span>
      <p className={`text-sm font-semibold ${T.foreground}`}>
        {filter === 'unread' ? "You're all caught up" : 'No notifications yet'}
      </p>
      <p className={`text-[13px] leading-[1.45] ${T.muted}`}>
        {filter === 'unread'
          ? 'New bookings, job orders and approvals show up here.'
          : 'When something needs you, it shows up here.'}
      </p>
    </div>
  );
}

function Failed({ onRetry, compact }: { onRetry: () => void; compact?: boolean }) {
  return (
    <div
      role="alert"
      className={`flex items-center gap-3 text-[13px] leading-[1.45] ${T.foreground} ${
        compact ? `border-t ${T.divider} px-4 py-3` : 'flex-col px-6 py-10 text-center'
      }`}
    >
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#fef3f2] text-[#b42318]">
        <TriangleAlert className="size-4" />
      </span>
      <span className="flex-1">Couldn't load your notifications.</span>
      <button type="button" onClick={onRetry} className={OUTLINE_BUTTON}>
        Retry
      </button>
    </div>
  );
}

export default function NotificationBell() {
  const { user } = useApp();
  const navigate = useNavigate();
  const wide = useWide();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>('unread');
  const [shown, setShown] = useState(PAGE_SIZE);
  const [spoken, setSpoken] = useState('');
  const [view, setView] = useState<'inbox' | 'settings'>('inbox');
  // The latest `openNotification`, for a desktop pop-up clicked later
  const openRef = useRef<(item: Notification) => void>(() => undefined);
  // Ids already shown, so only notifications that arrive while the app is open pop up a toast
  const seenRef = useRef<Set<string> | null>(null);
  const inFlightRef = useRef(false);
  // Read marks being saved, and how many there have been: a list asked for before or during a save
  // still shows the old marks, so it is dropped instead of turning items unread again
  const savingRef = useRef(0);
  const marksRef = useRef(0);

  const refresh = useCallback(async () => {
    if (!user || inFlightRef.current) return;
    if (document.visibilityState !== 'visible' && desktopNotificationState() !== 'on') return;
    inFlightRef.current = true;
    const marks = marksRef.current;
    try {
      const { data } = await api.get<NotificationPage>('/notifications');
      if (savingRef.current > 0 || marks !== marksRef.current) return;
      const items = data.items ?? [];
      const seen = seenRef.current;
      const fresh = seen ? items.filter((item) => !item.read && !seen.has(item.id)) : [];
      seenRef.current = new Set([...(seen ?? []), ...items.map((item) => item.id)]);
      setNotifications(items);
      setUnreadCount(data.unread ?? items.filter((item) => !item.read).length);
      setStatus('ready');
      if (document.visibilityState !== 'visible') {
        fresh.forEach((item) => showDesktopNotification(item, () => openRef.current(item)));
      }
      if (fresh.length > 0) {
        toast.info(fresh.length === 1 ? fresh[0].title : `${fresh.length} new updates`, { description: fresh[0].message });
        // New items are announced politely, whether or not the panel is open (as in VRMS)
        setSpoken(fresh.length === 1 ? `New notification: ${fresh[0].title}` : `${fresh.length} new notifications`);
      }
    } catch {
      // Keep what is shown; the next refresh tries again
      setStatus('error');
    } finally {
      inFlightRef.current = false;
    }
  }, [user]);

  useEffect(() => {
    // A different person signed in: start clean
    seenRef.current = null;
    setNotifications([]);
    setUnreadCount(0);
    setStatus('loading');
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, REFRESH_MS);
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [refresh]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setView('inbox');
      setFilter('unread');
      setShown(PAGE_SIZE);
      void refresh();
    }
  };
  const changeFilter = (next: Filter) => {
    setFilter(next);
    setShown(PAGE_SIZE);
  };

  /** Saves a read mark, then lists again so what is shown is what the server holds. */
  const saveRead = (path: string) => {
    savingRef.current += 1;
    marksRef.current += 1;
    api.post(path)
      .catch(() => { toast.error("Couldn't mark as read"); })
      .finally(() => { savingRef.current -= 1; void refresh(); });
  };

  const markAllRead = () => {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })));
    setUnreadCount(0);
    saveRead('/notifications/read-all');
  };
  const openNotification = (item: Notification) => {
    if (!item.read) {
      setNotifications((current) => current.map((entry) => entry.id === item.id ? { ...entry, read: true } : entry));
      setUnreadCount((count) => Math.max(0, count - 1));
      saveRead(`/notifications/${encodeURIComponent(item.id)}/read`);
    }
    setOpen(false);
    const path = notificationPath(item);
    if (path) navigate(path);
  };

  openRef.current = openNotification;

  const filtered = filter === 'unread' ? notifications.filter((item) => !item.read) : notifications;
  const visible = filtered.slice(0, shown);
  const badge = unreadCount > 0 ? (unreadCount > 99 ? '99+' : String(unreadCount)) : null;

  const trigger = (
    <button
      type="button"
      aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      title="Notifications"
      className={`relative flex size-10 items-center justify-center rounded-full ${T.foreground} ${T.accentHover} ${T.ring} data-[state=open]:bg-[#eef1f6] dark:text-slate-100 dark:hover:bg-slate-800 dark:data-[state=open]:bg-slate-800 max-sm:size-11`}
    >
      <Bell aria-hidden="true" className="size-5" />
      {badge && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1a1f6e] px-1 font-mono text-xs font-semibold text-white ring-2 ring-white dark:ring-slate-900"
        >
          {badge}
        </span>
      )}
    </button>
  );

  const panel = view === 'settings' ? (
    <NotificationSettings onBack={() => setView('inbox')} onChanged={() => void refresh()} />
  ) : (
    <section aria-label="Notifications" className="flex h-full min-h-0 flex-col text-left">
      <header className={`flex flex-col gap-3 border-b ${T.divider} px-4 pb-3 pt-4`}>
        <div className="flex items-center gap-2 pr-12 sm:pr-0">
          <h2 className={`flex-1 text-lg font-semibold leading-[1.35] ${T.foreground}`}>Notifications</h2>
          <button type="button" disabled={unreadCount === 0} onClick={markAllRead} className={GHOST_BUTTON}>
            <CheckCheck aria-hidden="true" className="size-4" />
            Mark all read
          </button>
          <button type="button" onClick={() => setView('settings')} aria-label="Notification settings" title="Notification settings" className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${T.muted} ${T.accentHover} ${T.ring}`}>
            <Settings aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div role="group" aria-label="Show" className="inline-flex h-10 max-w-full shrink-0 items-center gap-0.5 self-start rounded-lg bg-[#e6e9f2] p-[3px]">
          {(['unread', 'all'] as const).map((value) => {
            const selected = filter === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => { if (!selected) changeFilter(value); }}
                className={`inline-flex h-full items-center justify-center whitespace-nowrap rounded-md px-3 text-sm transition-colors ${T.ring} focus-visible:ring-offset-2 focus-visible:ring-offset-[#e6e9f2] ${
                  selected ? `bg-white font-semibold ${T.primary} ${T.segment}` : `font-medium ${T.mutedStrong} hover:text-[#0f172a]`
                }`}
              >
                {value === 'unread' ? 'Unread' : 'All'}
              </button>
            );
          })}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {status === 'loading' && notifications.length === 0 ? (
          <LoadingRows />
        ) : status === 'error' && notifications.length === 0 ? (
          <Failed onRetry={() => void refresh()} />
        ) : visible.length === 0 ? (
          <Empty filter={filter} />
        ) : (
          <>
            <ul className="flex flex-col">
              {visible.map((item) => {
                const unread = !item.read;
                return (
                  <li key={item.id} className={`border-b ${T.divider} last:border-b-0`}>
                    <button
                      type="button"
                      onClick={() => openNotification(item)}
                      aria-label={`${unread ? 'Unread: ' : ''}${item.title}`}
                      className={`flex w-full min-w-0 gap-3 px-4 py-3 text-left ${T.accentHover} outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1a1f6e]`}
                    >
                      <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${unread ? 'bg-[#1a1f6e]' : 'bg-transparent'}`} />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className={`text-sm leading-normal ${T.foreground} ${unread ? 'font-semibold' : 'font-medium'}`}>{item.title}</span>
                        <span className={`line-clamp-2 text-[13px] leading-[1.45] ${T.muted}`}>{item.message}</span>
                        <span className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-[1.4] ${T.muted}`}>
                          <time dateTime={item.createdAt}>{formatRelativeTime(item.createdAt)}</time>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {status === 'error' && <Failed onRetry={() => void refresh()} compact />}
            {filtered.length > shown && (
              <div className={`flex justify-center border-t ${T.divider} p-3`}>
                <button type="button" onClick={() => setShown((count) => count + PAGE_SIZE)} className={OUTLINE_BUTTON}>
                  Show more
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );

  return (
    <>
      <p aria-live="polite" className="sr-only">{spoken}</p>
      {wide ? (
        <Popover.Root open={open} onOpenChange={onOpenChange}>
          <Popover.Trigger asChild>{trigger}</Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="end"
              sideOffset={4}
              aria-label="Notifications"
              className={`z-[80] flex max-h-[min(560px,var(--radix-popover-content-available-height))] w-[400px] max-w-[var(--radix-popover-content-available-width)] flex-col overflow-hidden rounded-xl bg-white ${T.pop} outline-none`}
            >
              {panel}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      ) : (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
          <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[80] bg-[rgba(15,20,69,0.4)]" />
            <Dialog.Content className={`fixed inset-y-0 right-0 z-[80] flex h-full w-full flex-col bg-white ${T.dialog} outline-none`}>
              <Dialog.Title className="sr-only">Notifications</Dialog.Title>
              <Dialog.Description className="sr-only">Your notifications, newest first</Dialog.Description>
              {panel}
              <Dialog.Close
                className={`absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-lg ${T.muted} ${T.accentHover} hover:text-[#0f172a] ${T.ring}`}
              >
                <X aria-hidden="true" className="size-5" />
                <span className="sr-only">Close</span>
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}
