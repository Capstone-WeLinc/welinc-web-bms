import { isAxiosError } from 'axios';

/** The server's own words when it sent some, else `fallback`. */
export function apiMessage(err: unknown, fallback: string): string {
  const message = isAxiosError<{ message?: string | string[] }>(err) ? err.response?.data?.message : undefined;
  return (Array.isArray(message) ? message.join(', ') : message) || fallback;
}
