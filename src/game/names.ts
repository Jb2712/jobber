/** Ring-name generation and display-name moderation (shared by guests, leagues and rankings). */

const ADJECTIVES = [
  'Masked', 'Flying', 'Golden', 'Iron', 'Midnight', 'Rowdy', 'Silent', 'Electric', 'Crimson', 'Velvet', 'Thunder', 'Steel',
  'Lucky', 'Northern', 'Southern', 'Neon', 'Retro', 'Cosmic', 'Brawling', 'Technical', 'Daring', 'Dapper', 'Rugged', 'Mighty',
];
const NOUNS = [
  'Rookie', 'Journeyman', 'Jobber', 'Prospect', 'Brawler', 'Technician', 'Highflyer', 'Heel', 'Babyface', 'Enforcer',
  'Grappler', 'Luchador', 'Bruiser', 'Showman', 'Giant', 'Hotshot', 'Veteran', 'Tagger', 'Spotter', 'Underdog',
];

export function generateRingName(rand: () => number = Math.random): string {
  const a = ADJECTIVES[Math.floor(rand() * ADJECTIVES.length)];
  const n = NOUNS[Math.floor(rand() * NOUNS.length)];
  const num = 1000 + Math.floor(rand() * 9000);
  return `${a} ${n} ${num}`;
}

/**
 * Basic abuse filter. Deliberately small and readable; extend BLOCKED as needed.
 * Matching is on a de-leeted, letters-only form so "f.u.c.k" and "fvck" style dodges are caught.
 */
const BLOCKED = [
  'fuck', 'fuk', 'shit', 'cunt', 'nigg', 'nigga', 'fag', 'faggot', 'retard', 'rape', 'rapist', 'whore', 'slut', 'bitch',
  'dick', 'cock', 'pussy', 'nazi', 'hitler', 'kike', 'spic', 'chink', 'tranny', 'paki', 'wank', 'twat', 'porn', 'sex',
  'admin', 'moderator', 'official',
];

function deleet(s: string): string {
  return s
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/v/g, 'u')
    .replace(/[^a-z]/g, '');
}

export function moderateName(raw: string): { ok: true; name: string } | { ok: false; reason: string } {
  const name = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < 3 || name.length > 24) return { ok: false, reason: 'Names must be 3–24 characters.' };
  if (!/^[\p{L}\p{N} .'_-]+$/u.test(name)) return { ok: false, reason: 'Letters, numbers, spaces and . \' _ - only.' };
  const flat = deleet(name);
  if (BLOCKED.some((b) => flat.includes(b))) return { ok: false, reason: 'Please choose a different name.' };
  return { ok: true, name };
}
