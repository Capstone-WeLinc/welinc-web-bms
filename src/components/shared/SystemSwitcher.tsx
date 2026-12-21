import { Link } from 'react-router-dom';
import * as Popover from '@radix-ui/react-popover';
import { Grip, LayoutGrid, ShieldCheck } from 'lucide-react';
import { cn } from '../../lib/utils';
import { SYSTEM_ICONS, SYSTEM_LINES } from '../../lib/systemLines';
import { useSystemRoleLabel } from '../../lib/systemRoleNames';
import {
  holdsAdminAnywhere,
  openSystemUrl,
  otherSystems,
  suiteManagementUrl,
  switchSystemUrl,
  systemRoleTag,
} from '../../lib/session/switchSystem';
import type { User } from '../../lib/session/types';

// VRMS's design tokens, as the BMS bell uses them (NotificationBell.tsx), so the two sit together.
const RING = 'outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]';
const CARD = `flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[#0f172a] ${RING}`;
const TILE = 'flex size-10 shrink-0 items-center justify-center rounded-xl';
const TAG = 'shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold';
const OTHER_CARD = cn(CARD, 'border border-[#e2e8f0] hover:bg-[#eef1f6]');
const OTHER_TILE = cn(TILE, 'bg-[#eef0f8] text-[#1a1f6e]');
const OTHER_TAG = cn(TAG, 'bg-[#eef0f8] text-[#1a1f6e]');

function CardText({ title, line }: { title: string; line: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-sm font-semibold text-[#0f172a]">{title}</span>
      <span className="truncate text-xs font-normal text-[#5b6779]">{line}</span>
    </span>
  );
}

function SystemIcon({ system }: { system: string }) {
  const Icon = SYSTEM_ICONS[system] ?? ShieldCheck;
  return <Icon className="size-5" />;
}

/**
 * Spec bms/0031, after VRMS's `SystemSwitcher` (VRMS spec 0027, AC-9a): the grid button in the top
 * bar. Wide cards, one per row: BMS ticked, then your other systems (VMMMS, VRMS) with your role
 * there, each through the portal launcher's `open`, then Suite management for admins. The caller
 * shows it only when `canSwitchSystem` is true.
 */
export default function SystemSwitcher({ user, homePath }: { user: User | null; homePath: string }) {
  const label = useSystemRoleLabel();

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Switch system"
        title="Switch system"
        className={`flex size-10 items-center justify-center rounded-full text-[#0f172a] hover:bg-[#eef1f6] ${RING} data-[state=open]:bg-[#eef1f6] dark:text-slate-100 dark:hover:bg-slate-800 dark:data-[state=open]:bg-slate-800 max-sm:size-11`}
      >
        <Grip aria-hidden="true" className="size-5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={4}
          aria-label="Switch system"
          className="z-[80] w-[352px] max-w-[var(--radix-popover-content-available-width)] rounded-2xl bg-white p-0 shadow-[0_0_0_1px_rgba(15,20,69,0.08),0_12px_32px_rgba(15,20,69,0.18)] outline-none"
        >
          <nav aria-label="Switch system" className="flex flex-col">
            <div className="flex items-center px-4 pb-2.5 pt-3.5">
              <span className="flex-1 text-[13px] font-semibold text-[#475569]">Switch to</span>
              {/* It leaves the app, so a plain link */}
              <a
                href={switchSystemUrl()}
                className={`flex h-8 items-center gap-1.5 rounded-full border border-[#e2e8f0] px-3 text-[13px] font-semibold text-[#1a1f6e] hover:bg-[#eef1f6] ${RING}`}
              >
                <LayoutGrid aria-hidden="true" className="size-3.5" />
                Launcher
              </a>
            </div>
            <ul className="flex flex-col gap-2 px-3 pb-3">
              <li>
                <Popover.Close asChild>
                  <Link to={homePath} aria-current="page" className={cn(CARD, 'bg-[#eef1f6] ring-2 ring-inset ring-[#1a1f6e]')}>
                    <span aria-hidden="true" className={cn(TILE, 'bg-[#1a1f6e] text-[#e8b800]')}>
                      <SystemIcon system="BMS" />
                    </span>
                    <CardText title="BMS" line={SYSTEM_LINES.BMS} />
                    <span className={cn(TAG, 'bg-[#1a1f6e] text-white')}>You are here</span>
                  </Link>
                </Popover.Close>
              </li>
              {otherSystems(user).map((system) => {
                const tag = systemRoleTag(user, system, label);
                return (
                  <li key={system}>
                    <a href={openSystemUrl(system)} className={OTHER_CARD}>
                      <span aria-hidden="true" className={OTHER_TILE}>
                        <SystemIcon system={system} />
                      </span>
                      <CardText title={system} line={SYSTEM_LINES[system] ?? system} />
                      {tag && <span className={OTHER_TAG}>{tag}</span>}
                    </a>
                  </li>
                );
              })}
              {holdsAdminAnywhere(user) && (
                <li>
                  <a href={suiteManagementUrl()} className={OTHER_CARD}>
                    <span aria-hidden="true" className={OTHER_TILE}>
                      <ShieldCheck className="size-5" />
                    </span>
                    <CardText title="Suite management" line="Users and permissions" />
                    <span className={OTHER_TAG}>Admin</span>
                  </a>
                </li>
              )}
            </ul>
          </nav>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
