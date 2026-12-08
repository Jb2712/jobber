import { describe, expect, it } from 'vitest';
import { buildSuggestIndex, suggest } from '@/game/suggest';

const index = buildSuggestIndex([
  { entityKey: 'cena', canonical: 'John Cena', names: ['John Cena', 'Cena'] },
  { entityKey: 'austin', canonical: 'Steve Austin', names: ['Stone Cold Steve Austin', 'Stone Cold'] },
  { entityKey: 'jbl', canonical: 'John Bradshaw Layfield', names: ['JBL', 'Bradshaw'] },
  { entityKey: 'undertaker', canonical: 'The Undertaker', names: ['Undertaker', 'Taker'] },
  { entityKey: 'jericho', canonical: 'Chris Jericho', names: ['Y2J'] },
  // The same wrestler from another question: merged, listed once.
  { entityKey: 'cena', canonical: 'John Cena', names: ['Big Match John'] },
]);
const keys = (q: string) => suggest(q, index).map((s) => s.entityKey);

describe('suggest', () => {
  it('needs three letters before suggesting', () => {
    expect(suggest('jo', index)).toEqual([]);
  });

  it('ranks name prefixes first, then later-word prefixes, once per entity', () => {
    expect(keys('joh')).toEqual(['cena', 'jbl']);
    expect(keys('cen')).toEqual(['cena']);
    expect(keys('austi')).toEqual(['austin']);
    expect(keys('undert')).toEqual(['undertaker']);
  });

  it('tolerates typos in longer input', () => {
    expect(keys('jhon cena')).toEqual(['cena']);
    expect(keys('undertakr')).toEqual(['undertaker']);
    expect(keys('jerico')).toEqual(['jericho']);
  });

  it('fills in the spelling the player was typing, and shows who it is', () => {
    expect(suggest('stone c', index)[0]).toEqual({ entityKey: 'austin', value: 'Stone Cold Steve Austin', canonical: 'Steve Austin' });
    expect(suggest('john ce', index)[0].value).toBe('John Cena');
  });

  it('offers the correct spelling for misspelt aliases, and ranks singles above teams', () => {
    const idx = buildSuggestIndex([
      { entityKey: 'bret', canonical: 'Bret Hart', names: ['Brett Hart', 'The Hitman'] },
      { entityKey: 'hf', canonical: 'Bret Hart & Jim Neidhart', names: ['Hart Foundation'] },
    ]);
    expect(suggest('brett', idx).map((x) => x.value)).toEqual(['Bret Hart', 'Bret Hart & Jim Neidhart']);
    expect(suggest('hitm', idx)[0]).toEqual({ entityKey: 'bret', value: 'The Hitman', canonical: 'Bret Hart' });
    expect(suggest('bret hart &', idx)[0].entityKey).toBe('hf');
  });

  it('does not suggest wildly different names', () => {
    expect(keys('zzzzzz')).toEqual([]);
    expect(keys('hogan')).toEqual([]);
  });
});
