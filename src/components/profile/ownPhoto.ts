// Your photo, shown on the profile and in the account menu (as VRMS does, spec bms/0070).
import { useSyncExternalStore } from 'react';
import { getOwnPicture } from './api';

let picture: string | null = null;
let owner: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function setOwnPhoto(next: string | null) {
  picture = next;
  listeners.forEach((listener) => listener());
}

export const useOwnPhoto = () => useSyncExternalStore(subscribe, () => picture);

/** Reads the photo once per signed in person; without it the avatar shows initials. */
export function loadOwnPhoto(userId: string) {
  if (owner === userId) return;
  owner = userId;
  setOwnPhoto(null);
  getOwnPicture().then(setOwnPhoto).catch(() => { owner = null; });
}
