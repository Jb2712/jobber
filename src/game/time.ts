/**
 * UTC calendar helpers. The global daily reset is 06:00 GMT (UTC, all year round):
 * a show's date is the UTC date its day starts on, so 05:59 GMT still belongs to yesterday's show.
 */

export const DAY_MS = 86_400_000;
export const RESET_HOUR_UTC = 6;
const RESET_MS = RESET_HOUR_UTC * 3_600_000;

export function toDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseDateKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(new Date(now.getTime() - RESET_MS));
}

export function addDays(key: string, n: number): string {
  return toDateKey(new Date(parseDateKey(key).getTime() + n * DAY_MS));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDateKey(b).getTime() - parseDateKey(a).getTime()) / DAY_MS);
}

/** When the show for dateKey ends: the next day's 06:00 GMT. */
export function showEndsAt(dateKey: string): number {
  return parseDateKey(addDays(dateKey, 1)).getTime() + RESET_MS;
}

export function nextResetAt(now: Date = new Date()): Date {
  return new Date(showEndsAt(todayKey(now)));
}

/** First daily show date. Show #1 airs on this date; #N on LAUNCH_DATE + N - 1.
 *  The default matches the demo (show #1 on 8 December 2026), so both share show numbers and the lineup. */
export const DEFAULT_LAUNCH_DATE = '2026-12-08';
export function launchDate(): string {
  const v = process.env.NEXT_PUBLIC_LAUNCH_DATE || process.env.LAUNCH_DATE || DEFAULT_LAUNCH_DATE;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : DEFAULT_LAUNCH_DATE;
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
