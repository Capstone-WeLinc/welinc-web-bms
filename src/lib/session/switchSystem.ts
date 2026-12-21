import type { User } from './types';
import { PORTAL_URL } from './session';

/**
 * Switch system shows with two or more systems, or for a BMS Admin, whose launcher holds the
 * Admin card even with one system (spec 0007, AC-9 and AC-14). A suite admin's temporary Admin
 * grant counts, so they can get back to the portal to end it. A suite admin always gets it, since
 * the Suite management card is theirs to go to (spec bms/0031, as VRMS spec 0027 step 6a).
 */
export function canSwitchSystem(user: (Pick<User, 'systems' | 'role'> & Partial<Pick<User, 'suiteAdmin'>>) | null): boolean {
  if (!user) return false;
  return (user.systems?.length ?? 0) >= 2 || user.role === 'ADMIN' || user.suiteAdmin === true;
}

const portalBase = (portal: string) => portal.replace(/\/+$/, '');

/** The portal launcher, with BMS tagged "You're here" (AC-9, AC-16): the switcher's Launcher pill. */
export function switchSystemUrl(portal: string = PORTAL_URL): string {
  return `${portalBase(portal)}/?from=BMS`;
}

/** Spec bms/0031: the launcher starts that system's handoff at once (portal `open`, VRMS spec 0027 AC-13). */
export function openSystemUrl(system: string, portal: string = PORTAL_URL): string {
  return `${switchSystemUrl(portal)}&open=${encodeURIComponent(system)}`;
}

/** Spec bms/0031: the switcher's Suite management card. */
export function suiteManagementUrl(portal: string = PORTAL_URL): string {
  return `${portalBase(portal)}/admin`;
}

/** The other systems' cards come in suite order, after BMS (spec bms/0031). */
const OTHER_SYSTEMS = ['VMMS', 'VRMS'];

/**
 * The switcher's cards after BMS (spec bms/0031): the person's other systems from `user.systems`
 * (the list `canSwitchSystem` reads), VMMMS then VRMS. A code the suite doesn't know is left out.
 */
export function otherSystems(user: Pick<User, 'systems'> | null): string[] {
  const held = new Set(user?.systems ?? []);
  return OTHER_SYSTEMS.filter((system) => held.has(system));
}

/**
 * A card's tag, by the launcher's `roleTag` rule: "Admin" when the person holds `ADMIN` there,
 * else the first of their roles there (catalog order) by its catalog name (`label`), from
 * `user.systemRoles`. No entry, or no roles, means no tag.
 */
export function systemRoleTag(
  user: Partial<Pick<User, 'systemRoles'>> | null,
  system: string,
  label: (system: string, role: string) => string,
): string {
  const roles = user?.systemRoles?.find((entry) => entry.system === system)?.roles ?? [];
  if (roles.includes('ADMIN')) return 'Admin';
  return roles[0] ? label(system, roles[0]) : '';
}

/**
 * The Suite management card: a suite admin, or anyone holding `ADMIN` in any system, or the BMS
 * `ADMIN` in `user.roles`, so it still shows while an older welinc-auth lacks the new fields.
 */
export function holdsAdminAnywhere(user: Partial<Pick<User, 'roles' | 'systemRoles' | 'suiteAdmin'>> | null): boolean {
  if (!user) return false;
  return (
    user.suiteAdmin === true ||
    (user.systemRoles ?? []).some((entry) => entry.roles.includes('ADMIN')) ||
    (user.roles ?? []).some((assignment) => assignment.system === 'BMS' && assignment.role === 'ADMIN')
  );
}
