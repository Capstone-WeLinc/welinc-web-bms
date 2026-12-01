import { describe, it, expect, vi } from 'vitest';

vi.mock('./session', () => ({ PORTAL_URL: 'http://localhost:8000' }));

import {
  canSwitchSystem,
  holdsAdminAnywhere,
  openSystemUrl,
  otherSystems,
  suiteManagementUrl,
  switchSystemUrl,
  systemRoleTag,
} from './switchSystem';

// covers: spec 0007 AC-8, AC-9, AC-14
describe('Switch system', () => {
  it('shows with two or more systems, and an older answer counts as none', () => {
    expect(canSwitchSystem(null)).toBe(false);
    expect(canSwitchSystem({ systems: [], role: 'CUSTOMER_SUPPORT' })).toBe(false);
    expect(canSwitchSystem({ systems: ['BMS'], role: 'OPERATIONS' })).toBe(false);
    expect(canSwitchSystem({ systems: ['VMMS', 'BMS'], role: 'CUSTOMER_SUPPORT' })).toBe(true);
    expect(canSwitchSystem({ systems: undefined as unknown as string[], role: 'CUSTOMER_SUPPORT' })).toBe(false);
  });

  it('shows for a one system BMS Admin, whose launcher holds the Admin card (AC-14)', () => {
    expect(canSwitchSystem({ systems: ['BMS'], role: 'ADMIN' })).toBe(true);
  });

  it('opens the portal launcher with from=BMS', () => {
    expect(switchSystemUrl()).toBe('http://localhost:8000/?from=BMS');
    expect(switchSystemUrl('https://portal.test/')).toBe('https://portal.test/?from=BMS');
  });
});

// covers: spec bms/0031 (the grid button's panel, after VRMS spec 0027 AC-9a)
describe('System switcher panel', () => {
  it('shows for a one system suite admin, who has the Suite management card', () => {
    expect(canSwitchSystem({ systems: ['BMS'], role: 'OPERATIONS', suiteAdmin: true })).toBe(true);
  });

  it('opens another system through the launcher, and Suite management at /admin', () => {
    expect(openSystemUrl('VMMS')).toBe('http://localhost:8000/?from=BMS&open=VMMS');
    expect(openSystemUrl('VRMS', 'https://portal.test/')).toBe('https://portal.test/?from=BMS&open=VRMS');
    expect(suiteManagementUrl('https://portal.test/')).toBe('https://portal.test/admin');
  });

  it('lists the other held systems in suite order, never BMS or an unknown code', () => {
    expect(otherSystems(null)).toEqual([]);
    expect(otherSystems({ systems: ['BMS'] })).toEqual([]);
    expect(otherSystems({ systems: ['VRMS', 'BMS', 'XYZ', 'VMMS'] })).toEqual(['VMMS', 'VRMS']);
  });

  it('tags a card Admin, else the first role by its catalog name, else nothing', () => {
    const label = (system: string, role: string) => `${system}/${role}`;
    const user = { systemRoles: [{ system: 'VMMS', roles: ['FLEET_MANAGER', 'ADMIN'] }, { system: 'VRMS', roles: ['MECHANIC'] }, { system: 'BMS', roles: [] }] };
    expect(systemRoleTag(user, 'VMMS', label)).toBe('Admin');
    expect(systemRoleTag(user, 'VRMS', label)).toBe('VRMS/MECHANIC');
    expect(systemRoleTag(user, 'BMS', label)).toBe('');
    expect(systemRoleTag({}, 'VRMS', label)).toBe('');
  });

  it('shows Suite management to a suite admin or anyone holding ADMIN somewhere', () => {
    expect(holdsAdminAnywhere(null)).toBe(false);
    expect(holdsAdminAnywhere({ roles: [{ system: 'BMS', role: 'OPERATIONS' }], systemRoles: [] })).toBe(false);
    expect(holdsAdminAnywhere({ suiteAdmin: true })).toBe(true);
    expect(holdsAdminAnywhere({ systemRoles: [{ system: 'VRMS', roles: ['ADMIN'] }] })).toBe(true);
    // An older welinc-auth without the new fields: the BMS Admin still gets the card
    expect(holdsAdminAnywhere({ roles: [{ system: 'BMS', role: 'ADMIN' }] })).toBe(true);
  });
});
