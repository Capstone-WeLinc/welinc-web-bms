import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ListChecks, LogOut, UserRound } from 'lucide-react';
import { useHelp } from '../help/helpContext';
import { useApp } from '../../contexts/AppContext';
import { getRoleProfile } from '../../lib/auth';
import Avatar from '../profile/Avatar';
import { loadOwnPhoto, useOwnPhoto } from '../profile/ownPhoto';

// VRMS's design tokens, as the bell and the system switcher use them.
const RING = 'outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]';
const ITEM =
  'flex w-full cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[#0f172a] outline-none data-[highlighted]:bg-[#eef1f6] [&>svg]:size-4 [&>svg]:shrink-0';

/**
 * Spec bms/0031, after VRMS's `AccountMenu` (VRMS spec 0027, AC-10): your photo or initials top right,
 * opening your name and email, Your profile (your role's profile page) and Sign out. No
 * `aria-label`: the spoken name holds the visible initials.
 */
export default function AccountMenu() {
  const { user, logout } = useApp();
  const picture = useOwnPhoto();
  const help = useHelp();
  const userId = user?.id;
  useEffect(() => { if (userId) loadOwnPhoto(String(userId)); }, [userId]);
  if (!user) return null;
  const name = user.fullName || user.email;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={`flex size-10 items-center justify-center rounded-full ${RING} max-sm:size-11`}>
        <Avatar name={user.fullName} picture={picture} className="size-10" />
        <span className="sr-only">Account menu for {name}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-[80] w-64 rounded-xl bg-white p-1 shadow-[0_0_0_1px_rgba(15,20,69,0.08),0_12px_32px_rgba(15,20,69,0.18)] outline-none"
        >
          <DropdownMenu.Label className="flex items-center gap-3 px-2 py-1.5">
            <Avatar name={user.fullName} picture={picture} className="size-10" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#0f172a]">{user.fullName}</p>
              <p className="truncate text-xs text-[#5b6779]">{user.email}</p>
            </div>
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="-mx-1 my-1 h-px bg-[#e2e8f0]" />
          <DropdownMenu.Item asChild className={ITEM}>
            <Link to={getRoleProfile(user.role)}>
              <UserRound aria-hidden="true" />
              Your profile
            </Link>
          </DropdownMenu.Item>
          {/* Spec bms/0089: brings Getting started back any time, dismissed or not */}
          {help && help.steps.length > 0 && (
            <DropdownMenu.Item className={ITEM} onSelect={() => help.openWelcome()}>
              <ListChecks aria-hidden="true" />
              Getting started
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Separator className="-mx-1 my-1 h-px bg-[#e2e8f0]" />
          <DropdownMenu.Item className={ITEM} onSelect={() => logout()}>
            <LogOut aria-hidden="true" />
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
