import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import * as Popover from '@radix-ui/react-popover';
import { CircleHelp } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { pageFor, tipFor } from '../../lib/help/helpContent';
import { useHelp } from './helpContext';

/**
 * Spec bms/0089, after VRMS's "About this page": a small button beside the page title. Its few lines open
 * by themselves on the first visit to the page, without taking focus, and never again; the button opens
 * them any time. The page is read from the address, so a page needs no wiring.
 */
export default function AboutPage() {
  const { user } = useApp();
  const help = useHelp();
  const { pathname, search } = useLocation();
  const page = pageFor(pathname, search);
  const [open, setOpen] = useState(false);
  const [announce, setAnnounce] = useState('');
  const autoTried = useRef<string | null>(null);

  const tip = page ? tipFor(page, user?.role) : null;
  const status = help?.status;
  const seen = page ? help?.progress.tipsSeen.includes(page) : true;
  const waitsForWelcome = help ? help.welcomeOpen || help.welcomeAutoOpened || help.welcomePending : false;

  // First visit: open once, when the person's progress is known and Getting started is not in the way.
  useEffect(() => {
    if (!page || status !== 'ready' || seen || waitsForWelcome || autoTried.current === page) return;
    const timer = window.setTimeout(() => {
      autoTried.current = page;
      setOpen(true);
      const found = tipFor(page, user?.role);
      setAnnounce(`${found.title}. ${found.text}`);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [page, status, seen, waitsForWelcome, user?.role]);

  if (!tip || !page) return null;

  const change = (next: boolean) => {
    setOpen(next);
    if (!next) { setAnnounce(''); help?.markTip(page); }
  };

  return (
    <>
      <Popover.Root open={open} onOpenChange={change}>
        <Popover.Trigger asChild>
          <button type="button" aria-label="About this page" className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-[#5b6779] outline-none hover:bg-[#eef1f6] focus-visible:ring-2 focus-visible:ring-[#1a1f6e]">
            <CircleHelp aria-hidden="true" className="size-4" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={6} collisionPadding={16} onOpenAutoFocus={(event) => { if (autoTried.current === page && !seen) event.preventDefault(); }}
            className="z-[80] w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-white p-4 shadow-[0_0_0_1px_rgba(15,20,69,0.08),0_12px_32px_rgba(15,20,69,0.18)] outline-none">
            <p className="text-sm font-semibold text-[#0f172a]">{tip.title}</p>
            <p className="mt-1 text-sm text-[#334155]">{tip.text}</p>
            <div className="mt-3 text-right">
              <button type="button" onClick={() => change(false)} className="rounded-md px-2 py-1.5 text-sm font-medium text-[#1a1f6e] outline-none hover:bg-[#eef1f6] focus-visible:ring-2 focus-visible:ring-[#1a1f6e]">Got it</button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <span className="sr-only" aria-live="polite">{announce}</span>
    </>
  );
}
