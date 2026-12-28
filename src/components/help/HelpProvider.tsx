import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../lib/api';
import { useApp } from '../../contexts/AppContext';
import { introFor, stepForPath, stepsFor } from '../../lib/help/helpContent';
import { applyChange, EMPTY_PROGRESS, welcomeMayAutoOpen, type HelpChange, type HelpProgress } from '../../lib/help/helpProgress';
import GettingStartedDialog from './GettingStartedDialog';
import { HelpContext, type HelpState, type Status } from './helpContext';

const autoKey = (userId: string) => `welinc:help:auto:${userId}`;
const readFlag = (key: string) => { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } };
const writeFlag = (key: string) => { try { sessionStorage.setItem(key, '1'); } catch { /* private mode: it may open again in this tab, which is harmless */ } };

/**
 * Spec bms/0089, after VRMS spec 0054: loads the signed-in person's help progress once, ticks a step on
 * the first visit to its page, opens Getting started by itself at most once per tab session, and records
 * changes optimistically. A failed call is swallowed and never retried: the help just stays closed.
 */
export default function HelpProvider({ children }: { children: ReactNode }) {
  const { user } = useApp();
  const userId = user?.id ? String(user.id) : null;
  const role = user?.role ?? null;
  const { pathname, search } = useLocation();
  const [loaded, setLoaded] = useState<{ userId: string | null; status: Status; progress: HelpProgress }>({ userId: null, status: 'loading', progress: EMPTY_PROGRESS });
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [welcomeAutoOpened, setWelcomeAutoOpened] = useState(false);
  const lastPathname = useRef(pathname);

  const steps = useMemo(() => stepsFor(role), [role]);
  const mine = loaded.userId === userId;
  const status: Status = userId && mine ? loaded.status : 'loading';
  const progress = userId && mine ? loaded.progress : EMPTY_PROGRESS;

  useEffect(() => {
    if (!userId || steps.length === 0) return;
    let active = true;
    api.get<HelpProgress>('/help', { quiet: true })
      .then(({ data }) => { if (active) setLoaded({ userId, status: 'ready', progress: { ...EMPTY_PROGRESS, ...data } }); })
      .catch(() => { if (active) setLoaded({ userId, status: 'failed', progress: EMPTY_PROGRESS }); });
    return () => { active = false; };
  }, [userId, steps.length]);

  const record = useCallback((change: HelpChange) => {
    setLoaded((current) => (current.userId === userId ? { ...current, progress: applyChange(current.progress, change) } : current));
    api.patch('/help', change, { quiet: true }).catch(() => { /* never retried; the next sign in starts again */ });
  }, [userId]);

  // A page visit ticks its step, and ends the "dialog just opened by itself" wait.
  useEffect(() => {
    if (lastPathname.current !== pathname) { lastPathname.current = pathname; setWelcomeAutoOpened(false); }
    if (status !== 'ready') return;
    const step = stepForPath(role, pathname, search);
    if (step && !progress.stepsDone.includes(step)) record({ stepDone: step });
  }, [pathname, search, status, role, progress.stepsDone, record]);

  // Getting started opens by itself once per tab session, when the first page has had a moment to show.
  useEffect(() => {
    if (status !== 'ready' || !userId || welcomeOpen) return;
    if (!welcomeMayAutoOpen(progress, steps.map((step) => step.id)) || readFlag(autoKey(userId))) return;
    const timer = window.setTimeout(() => {
      // Another dialog is open (a tip popover is not one: it carries data-side)
      if (document.querySelector('[role="dialog"]:not([data-side])')) return;
      writeFlag(autoKey(userId));
      setWelcomeAutoOpened(true);
      setWelcomeOpen(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [status, userId, progress, steps, welcomeOpen]);

  const welcomePending = status === 'ready' && !!userId && !welcomeOpen && !welcomeAutoOpened
    && welcomeMayAutoOpen(progress, steps.map((step) => step.id)) && !readFlag(autoKey(userId));

  const value: HelpState = {
    status, progress, steps, intro: introFor(role), welcomeOpen, welcomeAutoOpened, welcomePending,
    openWelcome: () => setWelcomeOpen(true),
    closeWelcome: () => setWelcomeOpen(false),
    dismissWelcome: () => { setWelcomeOpen(false); record({ dismissWelcome: true }); },
    markTip: (id) => { if (status === 'ready' && !progress.tipsSeen.includes(id)) record({ tipSeen: id }); },
  };

  return (
    <HelpContext.Provider value={value}>
      {children}
      {steps.length > 0 && <GettingStartedDialog />}
    </HelpContext.Provider>
  );
}
