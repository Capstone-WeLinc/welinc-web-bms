import { useSyncExternalStore } from 'react';
import api from './api/axios';

// Spec bms/0031, as VRMS `src/lib/roles.ts`: the system switcher tags each card with your role
// there by the name welinc-auth's catalog gives it (`GET /auth/systems`, public), so a custom role
// shows the name a suite admin gave it. Read once when first needed and again when the window
// regains focus after 60 seconds. Until the catalog answers, a code reads in title case ("Chief
// mechanic" from CHIEF_MECHANIC, a custom C_ code without its prefix). Labels only.

export const ROLE_NAMES_TTL_MS = 60_000;

type SystemView = { code: string; roles: Array<{ code: string; name: string }> };

let names: ReadonlyMap<string, string> = new Map();
let readAt = 0;
let reading: Promise<void> | null = null;
let focusHooked = false;
const listeners = new Set<() => void>();

const nameKey = (system: string, role: string) => `${system}:${role}`;

/** "Chief mechanic" from CHIEF_MECHANIC, "Tire specialist" from C_TIRE_SPECIALIST. */
export function titleCase(code: string): string {
  const body = code.startsWith('C_') ? code.slice(2) : code;
  const words = body.toLowerCase().split('_').filter(Boolean).join(' ');
  return words ? words[0].toUpperCase() + words.slice(1) : code;
}

function emit() {
  for (const listener of listeners) listener();
}

/** Reads every system's role names once (concurrent calls share it); a failure keeps what is there. */
export function loadRoleNames(): Promise<void> {
  reading ??= api
    .get<{ systems: SystemView[] }>('/auth/systems', { quiet: true })
    .then((response) => {
      const systems = Array.isArray(response.data?.systems) ? response.data.systems : [];
      names = new Map(
        systems.flatMap((system) => (system.roles ?? []).map((role) => [nameKey(system.code, role.code), role.name] as const)),
      );
      readAt = Date.now();
      emit();
    })
    .catch(() => {
      // The title case fallback stays; the next focus tries again
    })
    .finally(() => {
      reading = null;
    });
  return reading;
}

function onFocus() {
  if (Date.now() - readAt >= ROLE_NAMES_TTL_MS) void loadRoleNames();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!focusHooked && typeof window !== 'undefined') {
    focusHooked = true;
    window.addEventListener('focus', onFocus);
    void loadRoleNames();
  }
  return () => {
    listeners.delete(listener);
  };
}

/** A role code of any system as people read it; re-renders when the catalog names arrive. */
export function useSystemRoleLabel(): (system: string, role: string) => string {
  const current = useSyncExternalStore(subscribe, () => names, () => names);
  return (system: string, role: string) => current.get(nameKey(system, role)) ?? titleCase(role);
}

/** Test seam: sets the names as if the catalog had answered (`SYSTEM:CODE` keys), or clears them. */
export function setRoleNamesForTest(next: Record<string, string> | null): void {
  names = new Map(Object.entries(next ?? {}));
  readAt = next ? Date.now() : 0;
  emit();
}
