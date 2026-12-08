/**
 * Trophy Cabinet definitions. Pure data + predicates over aggregated stats.
 * Badge artwork is drawn by src/art/badges.ts using `art`.
 */

export interface AchievementStats {
  showsCompleted: number; // daily + archive
  dailyCompleted: number;
  currentStreak: number;
  longestStreak: number;
  bestScore: number;
  lastScore: number;
  lastAllCorrect: boolean;
  lastFirstTier: string | null;
  hallOfFamerAnswers: number;
  historyCorrect: number;
  archiveCompleted: number;
  practiceCompleted: number;
  leagues: number;
}

export interface Achievement {
  key: string;
  name: string;
  description: string;
  art: 'boots' | 'rookie' | 'streak' | 'star' | 'belt' | 'perfect' | 'book' | 'gem' | 'iron' | 'sweep' | 'tape' | 'dark' | 'tag' | 'opener';
  test: (s: AchievementStats) => boolean;
  /** Progress towards the goal, for locked trophies. */
  progress?: (s: AchievementStats) => [number, number];
}

export const HISTORY_CATEGORIES = ['history', 'hall-of-fame', 'attitude-era', 'ruthless-aggression', 'managers', 'wrestlemania'];

export const ACHIEVEMENTS: Achievement[] = [
  { key: 'first-match', name: 'First Match', description: 'Complete your first show.', art: 'boots', test: (s) => s.showsCompleted >= 1, progress: (s) => [Math.min(1, s.showsCompleted), 1] },
  { key: 'rookie-of-the-year', name: 'Rookie of the Year', description: 'Complete seven shows.', art: 'rookie', test: (s) => s.showsCompleted >= 7, progress: (s) => [Math.min(7, s.showsCompleted), 7] },
  { key: 'iron-man', name: 'Iron Man', description: "Play Today's Show seven days in a row.", art: 'iron', test: (s) => s.longestStreak >= 7, progress: (s) => [Math.min(7, s.longestStreak), 7] },
  { key: 'the-streak', name: 'The Streak', description: "Play Today's Show thirty days in a row.", art: 'streak', test: (s) => s.longestStreak >= 30, progress: (s) => [Math.min(30, s.longestStreak), 30] },
  { key: 'main-event-material', name: 'Main Event Material', description: 'Score over 450 in a single show.', art: 'star', test: (s) => s.bestScore > 450 },
  { key: 'championship-material', name: 'Championship Material', description: 'Score over 600 in a single show.', art: 'belt', test: (s) => s.bestScore > 600 },
  { key: 'perfect-show', name: 'Perfect Show', description: 'Score 700: seven Hall of Famer answers.', art: 'perfect', test: (s) => s.bestScore >= 700 },
  { key: 'clean-finish', name: 'Clean Finish', description: 'Answer all seven questions in one show.', art: 'sweep', test: (s) => s.lastAllCorrect },
  { key: 'opening-statement', name: 'Opening Statement', description: 'Open a show with a Hall of Famer answer.', art: 'opener', test: (s) => s.lastFirstTier === 'hall-of-famer' },
  { key: 'wrestling-historian', name: 'Wrestling Historian', description: 'Answer 25 history, Hall of Fame and era questions correctly.', art: 'book', test: (s) => s.historyCorrect >= 25, progress: (s) => [Math.min(25, s.historyCorrect), 25] },
  { key: 'deep-cut-specialist', name: 'Deep Cut Specialist', description: 'Give 50 Hall of Famer answers.', art: 'gem', test: (s) => s.hallOfFamerAnswers >= 50, progress: (s) => [Math.min(50, s.hallOfFamerAnswers), 50] },
  { key: 'tape-collector', name: 'Tape Collector', description: 'Complete five shows from the Tape Library.', art: 'tape', test: (s) => s.archiveCompleted >= 5, progress: (s) => [Math.min(5, s.archiveCompleted), 5] },
  { key: 'dark-match-regular', name: 'Dark Match Regular', description: 'Complete ten Dark Matches.', art: 'dark', test: (s) => s.practiceCompleted >= 10, progress: (s) => [Math.min(10, s.practiceCompleted), 10] },
  { key: 'tag-partner', name: 'Tag Partner', description: 'Start or join a Promotion with friends.', art: 'tag', test: (s) => s.leagues >= 1 },
];

export const ACHIEVEMENT_BY_KEY = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.key, a]));

/** Consecutive-day streaks from a sorted list of YYYY-MM-DD keys (ascending, unique). */
export function computeStreaks(dates: string[], today: string): { current: number; longest: number } {
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  const day = (k: string) => Math.round(new Date(`${k}T00:00:00Z`).getTime() / 86_400_000);
  for (const d of dates) {
    const n = day(d);
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = n;
  }
  const t = day(today);
  const current = prev !== null && (prev === t || prev === t - 1) ? run : 0;
  return { current, longest };
}
