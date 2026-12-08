/** UTC calendar helpers. The global daily reset is midnight UTC. */

export const DAY_MS = 86_400_000;

export function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseDateKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function addDays(key: string, n: number): string {
  return toDateKey(new Date(parseDateKey(key).getTime() + n * DAY_MS));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDateKey(b).getTime() - parseDateKey(a).getTime()) / DAY_MS);
}

export function nextResetAt(now: Date = new Date()): Date {
  return parseDateKey(addDays(todayKey(now), 1));
}

/** First daily show date. Show #1 airs on this date; #N on LAUNCH_DATE + N - 1. */
export function launchDate(): string {
  const v = process.env.NEXT_PUBLIC_LAUNCH_DATE || process.env.LAUNCH_DATE || '2026-12-01';
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '2026-12-01';
}

export function showNumberForDate(dateKey: string): number {
  return daysBetween(launchDate(), dateKey) + 1;
}

export function dateForShowNumber(n: number): string {
  return addDays(launchDate(), n - 1);
}

/** Monday (UTC) of the week containing dateKey. */
export function weekStart(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(dateKey, -dow);
}

export function monthStart(dateKey: string): string {
  return `${dateKey.slice(0, 7)}-01`;
}

export function formatShowDate(dateKey: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }): string {
  return parseDateKey(dateKey).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
}

export function padShowNumber(n: number): string {
  return String(n).padStart(3, '0');
}
