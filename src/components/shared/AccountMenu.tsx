import { Link } from 'react-router-dom';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { LogOut, UserRound } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { getRoleProfile } from '../../lib/auth';
import { cn } from '../../lib/utils';

// VRMS's design tokens, as the bell and the system switcher use them.
const RING = 'outline-none focus-visible:ring-2 focus-visible:ring-[#1a1f6e]';
const ITEM =
  'flex w-full cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[#0f172a] outline-none data-[highlighted]:bg-[#eef1f6] [&>svg]:size-4 [&>svg]:shrink-0';

/** The same initials as the sidebar footer, so the two always agree. */
function initialsOf(name: string | undefined): string {
  return name ? name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase() : 'AD';
}

function Initials({ name, className }: { name: string | undefined; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-[#1a1f6e] text-xs font-semibold text-white', className)}
    >
      {initialsOf(name)}
    </span>
  );
}

/**
 * Spec bms/0031, after VRMS's `AccountMenu` (VRMS spec 0027, AC-10): your initials top right,
 * opening your name and email, Your profile (your role's profile page) and Sign out. No
 * `aria-label`: the spoken name holds the visible initials.
 */
export default function AccountMenu() {
  const { user, logout } = useApp();
  if (!user) return null;
  const name = user.fullName || user.email;

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={`flex size-10 items-center justify-center rounded-full ${RING} max-sm:size-11`}>
        <Initials name={user.fullName} className="size-10" />
        <span className="sr-only">Account menu for {name}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-[80] w-64 rounded-xl bg-white p-1 shadow-[0_0_0_1px_rgba(15,20,69,0.08),0_12px_32px_rgba(15,20,69,0.18)] outline-none"
        >
          <DropdownMenu.Label className="flex items-center gap-3 px-2 py-1.5">
            <Initials name={user.fullName} className="size-10" />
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
