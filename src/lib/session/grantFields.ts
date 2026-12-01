import type { SystemRoles } from './types';

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * `user.systemRoles` from welinc-auth's refresh answer (spec bms/0031, as VRMS spec 0027 step 6a):
 * an entry is kept only when `system` is a string and `roles` an array of strings. Missing or
 * malformed reads as `[]`, so an older welinc-auth shows the switcher cards with no role tag.
 */
export function toSystemRoles(value: unknown): SystemRoles[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null) return [];
    const { system, roles } = entry as Record<string, unknown>;
    return typeof system === 'string' && isStringArray(roles) ? [{ system, roles: [...roles] }] : [];
  });
}
