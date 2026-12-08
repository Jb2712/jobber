import { describe, expect, it } from 'vitest';
import { nextResetAt, showEndsAt, todayKey } from '../src/game/time';
import { msToNextShow, showNumber } from '../src/game/challenge';

const at = (iso: string) => new Date(iso);

describe('daily reset at 06:00 GMT', () => {
  it('keeps the previous show until 06:00', () => {
    expect(todayKey(at('2026-12-09T05:59:59Z'))).toBe('2026-12-08');
    expect(todayKey(at('2026-12-09T06:00:00Z'))).toBe('2026-12-09');
    expect(showNumber(Date.parse('2026-12-08T06:00:00Z'))).toBe(1);
    expect(showNumber(Date.parse('2026-12-09T05:59:59Z'))).toBe(1);
    expect(showNumber(Date.parse('2026-12-09T06:00:00Z'))).toBe(2);
  });

  it('counts down to the next 06:00', () => {
    expect(nextResetAt(at('2026-12-08T23:00:00Z')).toISOString()).toBe('2026-12-09T06:00:00.000Z');
    expect(nextResetAt(at('2026-12-09T03:00:00Z')).toISOString()).toBe('2026-12-09T06:00:00.000Z');
    expect(msToNextShow(Date.parse('2026-12-08T23:00:00Z'))).toBe(7 * 3_600_000);
    expect(showEndsAt('2026-12-08')).toBe(Date.parse('2026-12-09T06:00:00Z'));
  });
});
