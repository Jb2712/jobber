/**
 * Seasonal specials: a show on a matching date gets a title, a banner, preferred
 * categories when auto-scheduled, and a decoration layer in the arena art.
 * Data-driven — add entries here.
 */
import type { CategoryKey } from './config';

export interface Special {
  key: 'royal-rumble' | 'wrestlemania' | 'summerslam' | 'survivor-series' | 'halloween' | 'christmas' | 'new-year';
  title: string;
  /** Inclusive MM-DD ranges. */
  ranges: [string, string][];
  prefer: CategoryKey[];
  decoration: 'confetti' | 'pumpkins' | 'snow' | 'spotlights' | 'leaves' | 'fireworks';
}

export const SPECIALS: Special[] = [
  { key: 'new-year', title: 'New Year Special', ranges: [['01-01', '01-01']], prefer: ['history', 'hall-of-fame'], decoration: 'fireworks' },
  { key: 'royal-rumble', title: 'Royal Rumble Season', ranges: [['01-20', '02-02']], prefer: ['royal-rumble'], decoration: 'confetti' },
  { key: 'wrestlemania', title: 'WrestleMania Weekend', ranges: [['04-01', '04-20']], prefer: ['wrestlemania', 'hall-of-fame'], decoration: 'fireworks' },
  { key: 'summerslam', title: 'SummerSlam Season', ranges: [['07-28', '08-05']], prefer: ['events'], decoration: 'spotlights' },
  { key: 'halloween', title: 'Halloween Havoc Special', ranges: [['10-29', '10-31']], prefer: ['stipulations', 'attitude-era'], decoration: 'pumpkins' },
  { key: 'survivor-series', title: 'Survivor Series Season', ranges: [['11-20', '11-30']], prefer: ['events', 'factions'], decoration: 'leaves' },
  { key: 'christmas', title: 'Christmas Special', ranges: [['12-24', '12-26']], prefer: ['history', 'video-games'], decoration: 'snow' },
];

export function specialForDate(dateKey: string): Special | null {
  const md = dateKey.slice(5);
  return SPECIALS.find((s) => s.ranges.some(([a, b]) => md >= a && md <= b)) ?? null;
}

export function specialByKey(key: string | null | undefined): Special | null {
  return SPECIALS.find((s) => s.key === key) ?? null;
}
