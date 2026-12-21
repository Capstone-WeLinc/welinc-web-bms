// The welinc-auth profile routes, the same ones VRMS calls (spec bms/0070).
import { api } from '../../lib/api';

type SystemType = 'VRMS' | 'VMMS' | 'BMS' | 'SHARED';
export type SystemView = { code: string; name: string; roles: { code: string; name: string }[] };
export type ManagedUser = { id: string; name: string; email: string; contact: string | null; emailVerified: boolean };

/** `/auth/me`: the profile plus the address of a pending email change, or null (suite spec 0009, AC-20). */
export type CurrentUser = ManagedUser & { pendingEmail: string | null; profilePicture: string | null };

export async function getCurrentUser(): Promise<CurrentUser> {
  const response = await api.get<CurrentUser>('/auth/me');
  return response.data;
}

/** Your photo's stored path, for the account menu. No toast: without it the menu shows initials. */
export async function getOwnPicture(): Promise<string | null> {
  const response = await api.get<CurrentUser>('/auth/me');
  return response.data.profilePicture;
}

/** Suite spec 0021, AC-1: sets your photo and answers its stored path. */
export async function uploadOwnPicture(photo: File): Promise<string | null> {
  const body = new FormData();
  body.append('file', photo);
  const response = await api.post<{ profilePicture: string | null }>('/auth/profile/picture', body, {
    // The instance default is JSON, which would make axios turn the FormData into JSON
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data.profilePicture;
}

/** Suite spec 0021, AC-3. */
export async function removeOwnPicture(): Promise<null> {
  await api.delete('/auth/profile/picture');
  return null;
}

/** A started email change (AC-17). `users.email` stays the same until the code is used. */
export interface PendingEmailChange {
  pendingEmail: string;
  expiresAt: string;
  resendAfter: number;
}

/** Starts a change of your own email, or resends the code when `newEmail` is the pending one (AC-17, AC-19). */
export async function startEmailChange(payload: { newEmail: string; currentPassword: string }): Promise<PendingEmailChange> {
  const response = await api.post<PendingEmailChange>('/auth/profile/email', payload);
  return response.data;
}

/** The code sent to the new address; the answer is your profile with the new email (AC-18). */
export async function verifyEmailChange(code: string): Promise<ManagedUser> {
  const response = await api.post<ManagedUser>('/auth/profile/email/verify', { code });
  return response.data;
}

/** Drops a pending email change; fine when there is none (AC-19). */
export async function cancelEmailChange(): Promise<void> {
  await api.delete('/auth/profile/email');
}

/** Every system's roles in display order; public and cached for a minute (spec 0004, AC-16). */
export async function getSystems(): Promise<SystemView[]> {
  const response = await api.get<{ systems: SystemView[] }>('/auth/systems');
  return response.data.systems;
}

/** Name and contact only: your email changes through `startEmailChange` (suite spec 0009, AC-20). */
export async function updateOwnProfile(payload: { name?: string; contact?: string }): Promise<ManagedUser> {
  const response = await api.patch<ManagedUser>('/auth/profile', payload);
  return response.data;
}

export async function changeOwnPassword(payload: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<ManagedUser> {
  const response = await api.patch<ManagedUser>('/auth/profile/password', payload);
  return response.data;
}

// Suite spec 0012: password recheck and account deletion

export type DeletionRequestStatus = 'PENDING' | 'CANCELLED' | 'REJECTED' | 'APPROVED' | 'RESTORED' | 'ERASED';

export interface DeletionRequest {
  id: string;
  status: DeletionRequestStatus;
  reason: string | null;
  requestedAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  /** When the account's personal data is erased; set once approved. */
  eraseAfter: string | null;
  /** Admin routes only. */
  user?: { id: string; name: string; email: string; systems: SystemType[] };
}

/** AC-1: the right password answers a 5 minute, one use token for `purpose`. */
export async function verifyPassword(password: string): Promise<{ reauthToken: string; expiresAt: string }> {
  const response = await api.post<{ reauthToken: string; expiresAt: string }>(
    '/auth/profile/verify-password',
    { password, purpose: 'ACCOUNT_DELETION' }
  );
  return response.data;
}

/** AC-4: uses up the token; the reason is optional (500 characters at most). */
export async function requestAccountDeletion(reauthToken: string, reason: string): Promise<DeletionRequest> {
  const trimmed = reason.trim();
  const response = await api.post<DeletionRequest>(
    '/auth/profile/deletion-request',
    { reauthToken, ...(trimmed ? { reason: trimmed } : {}) }
  );
  return response.data;
}

/** AC-6: your latest request, or null. */
export async function getOwnDeletionRequest(): Promise<DeletionRequest | null> {
  const response = await api.get<{ request: DeletionRequest | null }>('/auth/profile/deletion-request');
  return response.data.request;
}

/** AC-7: cancels a pending request; fine when there is none. */
export async function cancelDeletionRequest(): Promise<void> {
  await api.delete('/auth/profile/deletion-request');
}

/** One signed in session, as welinc-auth lists it (spec 0003, AC-31). */
export interface SessionView {
  sid: string;
  kind: 'web' | 'mobile';
  /** "Chrome on Windows", or the name a phone app reported. */
  device: string;
  /** The login client: `portal` or a mobile app such as `vmms-mobile`. */
  client: string;
  /** Each system this session has opened. */
  systems: SystemType[];
  createdAt: string;
  lastActiveAt: string;
  /** Only in your own list: true for the session this tab uses. */
  current?: boolean;
}

/** Your live sessions, newest activity first. */
export async function listMySessions(): Promise<SessionView[]> {
  const response = await api.get<{ sessions: SessionView[] }>('/auth/me/sessions');
  return response.data.sessions;
}

/** Ends one of your own sessions on every system. */
export async function endMySession(sid: string): Promise<void> {
  await api.delete(`/auth/me/sessions/${sid}`);
}


// Spec 0011: account activity from welinc-auth, the same routes VMMMS and BMS read.

export type ActivityCategory = 'SIGN_IN' | 'SESSION' | 'CODE' | 'ACCOUNT';
export type ActorKind = 'SELF' | 'ADMIN' | 'SYSTEM';

/** One event (spec 0011, EventView). Your own view carries the actor only as a kind. */
export interface ActivityEvent {
  id: string;
  category: ActivityCategory;
  type: string;
  reason: string | null;
  system: Exclude<SystemType, 'SHARED'> | null;
  sessionId: string | null;
  client?: string | null;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  attemptsLeft: number | null;
  address: string | null;
  localNetwork: boolean;
  device: string | null;
  userAgent: string | null;
  country: string | null;
  network: string | null;
  createdAt: string;
  actor: { kind: ActorKind; id?: string; name?: string };
}

export interface ActivityPage {
  data: ActivityEvent[];
  nextCursor: string | null;
}

export interface ActivityCatalog {
  categories: { code: ActivityCategory; label: string }[];
  types: { code: string; category: ActivityCategory; label: string; labelAdmin: string }[];
  reasons: { code: string; label: string }[];
}

export interface ActivityQuery {
  cursor?: string | null;
  limit?: number;
  category?: ActivityCategory[];
}

function params(query: ActivityQuery) {
  return {
    ...(query.cursor ? { cursor: query.cursor } : {}),
    ...(query.limit ? { limit: query.limit } : {}),
    ...(query.category && query.category.length > 0 ? { category: query.category.join(',') } : {}),
  };
}

/** Your own events from every system, newest first (AC-11). */
export async function getMyActivity(query: ActivityQuery = {}): Promise<ActivityPage> {
  const response = await api.get<ActivityPage>('/auth/profile/activity', { params: params(query) });
  return response.data;
}

/** The catalog is the same for everyone and changes only with a deploy: fetched once, kept 5 minutes (AC-19). */
const CATALOG_TTL_MS = 5 * 60 * 1000;
let catalogCache: { at: number; value: Promise<ActivityCatalog> } | null = null;

export function getActivityCatalog(now = Date.now()): Promise<ActivityCatalog> {
  if (catalogCache && now - catalogCache.at < CATALOG_TTL_MS) return catalogCache.value;
  const value = api.get<ActivityCatalog>('/auth/activity/catalog').then((r) => r.data);
  catalogCache = { at: now, value };
  // A failed load is not kept, so Retry asks again
  value.catch(() => {
    if (catalogCache?.value === value) catalogCache = null;
  });
  return value;
}

