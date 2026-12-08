import { describe, expect, it } from 'vitest';
import { normalize, compact, sanitizeInput } from '../src/game/normalize';
import { buildMatchIndex, editDistance, fuzzTolerance, matchAnswer, type NameSet } from '../src/game/matcher';

const answers: NameSet[] = [
  { entityKey: 'w:Triple H', canonical: 'Triple H', names: ['HHH', 'Hunter Hearst Helmsley', 'Paul Levesque'] },
  { entityKey: 'w:Shane Douglas', canonical: 'Dean Douglas', names: ['Shane Douglas'] },
  { entityKey: 'w:The Miz', canonical: 'The Miz', names: ['Miz', 'Mike Mizanin'] },
  { entityKey: 'w:Jeff Hardy', canonical: 'Jeff Hardy', names: [] },
  { entityKey: 'w:Rey Mysterio', canonical: 'Rey Mysterio', names: ['Rey Misterio'] },
  { entityKey: 'w:Big Show', canonical: 'Big Show', names: ['The Giant', 'Paul Wight'] },
  { entityKey: 'w:Edge (wrestler)', canonical: 'Edge', names: ['Adam Copeland'] },
  { entityKey: 'w:D-Lo Brown', canonical: "D'Lo Brown", names: [] },
  { entityKey: 'w:Jimmy Uso', canonical: 'Jimmy Uso', names: [] },
  { entityKey: 'w:Stone Cold Steve Austin', canonical: 'Stone Cold Steve Austin', names: ['Steve Austin', 'Stone Cold'] },
  { entityKey: 'w:Ultimate Warrior', canonical: 'The Ultimate Warrior', names: ['Warrior'] },
];
const distractors: NameSet[] = [
  { entityKey: 'w:Matt Hardy', canonical: 'Matt Hardy', names: [] },
  { entityKey: 'w:Dominik Mysterio', canonical: 'Dominik Mysterio', names: [] },
  { entityKey: 'w:Big E', canonical: 'Big E', names: ['Big E Langston'] },
  { entityKey: 'w:Eve Torres', canonical: 'Eve Torres', names: ['Eve'] },
  { entityKey: 'w:Jey Uso', canonical: 'Jey Uso', names: [] },
  { entityKey: 'w:Austin Theory', canonical: 'Austin Theory', names: [] },
  { entityKey: 'w:Kane', canonical: 'Kane', names: ['Isaac Yankem'] },
];
const idx = buildMatchIndex(answers, distractors);
const ok = (s: string) => matchAnswer(s, idx);

describe('normalize', () => {
  it('handles case, accents, punctuation, articles and spacing', () => {
    expect(normalize('  The Undertaker! ')).toBe('undertaker');
    expect(normalize('Rey Mystério')).toBe('rey mysterio');
    expect(normalize("D'Lo Brown")).toBe('dlo brown');
    expect(normalize('D-Generation X')).toBe('d generation x');
    expect(normalize('Too Cool & Rikishi')).toBe('too cool and rikishi');
    expect(normalize('WrestleMania Three')).toBe('wrestlemania 3');
    expect(normalize('WrestleMania III')).toBe('wrestlemania 3');
    expect(normalize('The')).toBe('the');
    expect(compact(normalize('Big Show'))).toBe('bigshow');
  });
  it('sanitises raw input', () => {
    expect(sanitizeInput('  hi\u0000 there​  ')).toBe('hi there');
    expect(sanitizeInput(42)).toBe('');
    expect(sanitizeInput('x'.repeat(100), 10)).toHaveLength(10);
  });
});

describe('edit distance', () => {
  it('counts transpositions as one edit', () => {
    expect(editDistance('cena', 'cean')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('abc', 'abc')).toBe(0);
  });
  it('scales tolerance with length', () => {
    expect(fuzzTolerance(4)).toBe(0);
    expect(fuzzTolerance(6)).toBe(1);
    expect(fuzzTolerance(10)).toBe(2);
    expect(fuzzTolerance(20)).toBe(3);
  });
});

describe('matchAnswer', () => {
  it('accepts canonical names, aliases, abbreviations and real names', () => {
    for (const s of ['Triple H', 'triple h', 'HHH', 'hhh', 'Hunter Hearst Helmsley', 'Paul Levesque', 'Dean Douglas', 'Shane Douglas', 'the miz', 'Miz']) {
      expect(ok(s), s).toMatchObject({ kind: 'correct' });
    }
    expect(ok('HHH')).toMatchObject({ entityKey: 'w:Triple H', fuzzy: false });
  });
  it('ignores punctuation, spacing and accents', () => {
    expect(ok('D Lo Brown')).toMatchObject({ kind: 'correct', entityKey: 'w:D-Lo Brown' });
    expect(ok('dlo brown')).toMatchObject({ kind: 'correct' });
    expect(ok('Bigshow')).toMatchObject({ kind: 'correct', entityKey: 'w:Big Show' });
    expect(ok('Rey Mystério')).toMatchObject({ kind: 'correct', entityKey: 'w:Rey Mysterio' });
    expect(ok('  ULTIMATE   warrior ')).toMatchObject({ kind: 'correct' });
  });
  it('tolerates reasonable typos on longer names', () => {
    expect(ok('Hunter Hurst Helmsley')).toMatchObject({ kind: 'correct', fuzzy: true });
    expect(ok('Stone Cold Steve Austen')).toMatchObject({ kind: 'correct', entityKey: 'w:Stone Cold Steve Austin' });
    expect(ok('Dean Duglas')).toMatchObject({ kind: 'correct', entityKey: 'w:Shane Douglas' });
  });
  it('rejects a real wrestler who is not an answer instead of "correcting" them', () => {
    expect(ok('Matt Hardy')).toMatchObject({ kind: 'incorrect', reason: 'not-on-list' });
    expect(ok('Dominik Mysterio')).toMatchObject({ kind: 'incorrect', reason: 'not-on-list' });
    expect(ok('Jey Uso')).toMatchObject({ kind: 'incorrect', reason: 'not-on-list' });
    expect(ok('Big E')).toMatchObject({ kind: 'incorrect', reason: 'not-on-list' });
    expect(ok('Eve')).toMatchObject({ kind: 'incorrect' });
    expect(ok('Kane')).toMatchObject({ kind: 'incorrect', reason: 'not-on-list' });
    expect(ok('Austin Theory')).toMatchObject({ kind: 'incorrect' });
  });
  it('is strict on short inputs', () => {
    expect(ok('Edge')).toMatchObject({ kind: 'correct' });
    expect(ok('Edg')).toMatchObject({ kind: 'incorrect' });
    expect(ok('Egde')).toMatchObject({ kind: 'incorrect' });
    expect(ok('HH')).toMatchObject({ kind: 'incorrect' });
    expect(ok('Mix')).toMatchObject({ kind: 'incorrect' });
  });
  it('rejects ambiguous near-misses between an answer and a non-answer', () => {
    // "Jeff Hardy" vs "Matt Hardy": "Jaff Hardy" is 1 from Jeff and 2 from Matt -> correct; "Mett Hardy" is closer to Matt -> incorrect
    expect(ok('Jaff Hardy')).toMatchObject({ kind: 'correct', entityKey: 'w:Jeff Hardy' });
    expect(ok('Mett Hardy')).toMatchObject({ kind: 'incorrect' });
    // Jimmy vs Jey: "Jimy Uso" is 1 from Jimmy Uso
    expect(ok('Jimy Uso')).toMatchObject({ kind: 'correct', entityKey: 'w:Jimmy Uso' });
  });
  it('rejects empty, junk and partial names', () => {
    expect(ok('')).toMatchObject({ kind: 'incorrect', reason: 'empty' });
    expect(ok('   ')).toMatchObject({ kind: 'incorrect', reason: 'empty' });
    expect(ok('asdfgh')).toMatchObject({ kind: 'incorrect', reason: 'unknown' });
    expect(ok('Hardy')).toMatchObject({ kind: 'incorrect' });
    expect(ok('Steve')).toMatchObject({ kind: 'incorrect' });
  });
});
