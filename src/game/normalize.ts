/**
 * Answer normalisation. Pure and isomorphic.
 *
 * normalize("  The Undertaker! ") === "undertaker"
 * normalize("Rey Mystério")       === "rey mysterio"
 * normalize("D-Generation X")     === "d generation x"
 */

const NUMBER_WORDS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
  eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18',
  nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50',
};

const ROMAN: Record<string, string> = { ii: '2', iii: '3', iv: '4', vi: '6', vii: '7', viii: '8', ix: '9', xi: '11', xii: '12' };

export function stripDiacritics(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

/** Lowercase, strip accents/punctuation, unify connectors, collapse whitespace, drop leading articles. */
export function normalize(input: string): string {
  let s = stripDiacritics(String(input ?? '')).toLowerCase();
  s = s
    .replace(/[‘’‛′'`´]/g, '') // apostrophes vanish: "D'Lo" -> "dlo"
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' and ')
    .replace(/\bvs\.?\b/g, ' vs ')
    .replace(/[^a-z0-9\s]/g, ' ') // all other punctuation is a word break
    .replace(/\s+/g, ' ')
    .trim();
  const words = s.split(' ').filter(Boolean).map((w) => NUMBER_WORDS[w] ?? ROMAN[w] ?? w);
  // drop leading article ("the rock" -> "rock"), but never reduce to nothing
  while (words.length > 1 && (words[0] === 'the' || words[0] === 'a')) words.shift();
  return words.join(' ');
}

/** Spaceless variant for comparing "Big Show" / "Bigshow", "Dlo Brown" / "D Lo Brown". */
export function compact(normalized: string): string {
  return normalized.replace(/ /g, '');
}

/** Sanitise raw user input for storage/display: trims, strips control chars, caps length. */
export function sanitizeInput(input: unknown, maxLen = 60): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}
