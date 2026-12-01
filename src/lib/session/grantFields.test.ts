import { describe, it, expect } from 'vitest';
import { toSystemRoles } from './grantFields';

// covers: spec bms/0031 (user.systemRoles, display only)
describe('toSystemRoles', () => {
  it('keeps well formed entries in order', () => {
    expect(toSystemRoles([{ system: 'VMMS', roles: ['ADMIN'] }, { system: 'VRMS', roles: [] }])).toEqual([
      { system: 'VMMS', roles: ['ADMIN'] },
      { system: 'VRMS', roles: [] },
    ]);
  });

  it('reads a missing or malformed answer as none, dropping only the bad entries', () => {
    expect(toSystemRoles(undefined)).toEqual([]);
    expect(toSystemRoles('VMMS')).toEqual([]);
    expect(toSystemRoles([null, { system: 3, roles: [] }, { system: 'VRMS', roles: ['A', 2] }, { system: 'VMMS', roles: ['X'] }])).toEqual([
      { system: 'VMMS', roles: ['X'] },
    ]);
  });
});
