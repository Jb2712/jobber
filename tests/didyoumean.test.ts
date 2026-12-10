import { describe, expect, it } from 'vitest';
import { buildDidYouMeanIndex, didYouMean } from '@/game/didyoumean';

const index = buildDidYouMeanIndex([
  { entityKey: 'hbk', canonical: 'Shawn Michaels', names: ['HBK', 'Shawn Micheals'] },
  { entityKey: 'orton', canonical: 'Randy Orton', names: ['The Viper'] },
  { entityKey: 'bob-orton', canonical: 'Cowboy Bob Orton', names: ['Bob Orton'] },
  { entityKey: 'jeff', canonical: 'Jeff Hardy', names: ['Hardy'] },
  { entityKey: 'matt', canonical: 'Matt Hardy', names: ['Hardy'] },
  { entityKey: 'undertaker', canonical: 'The Undertaker', names: ['Undertaker'] },
  { entityKey: 'cena', canonical: 'John Cena', names: [] },
  { entityKey: 'morrison', canonical: 'John Morrison', names: [] },
  { entityKey: 'laurinaitis', canonical: 'John Laurinaitis', names: [] },
  { entityKey: 'bradshaw', canonical: 'John Bradshaw Layfield', names: ['JBL'] },
  { entityKey: 'jericho', canonical: 'Chris Jericho', names: ['Y2J'] },
  // The same wrestler from another question: offered once.
  { entityKey: 'hbk', canonical: 'Shawn Michaels', names: ['The Heartbreak Kid'] },
]);

describe('didYouMean', () => {
  it('offers the right spelling for a misspelt name', () => {
    expect(didYouMean('Shawn Michales', index)).toEqual(['Shawn Michaels']);
    expect(didYouMean('undertakr', index)).toEqual(['The Undertaker']);
    expect(didYouMean('Chris Jerico', index)).toEqual(['Chris Jericho']);
    expect(didYouMean('heartbrake kid', index)).toEqual(['The Heartbreak Kid']);
  });

  it('turns a misspelt alias into the proper name', () => {
    expect(didYouMean('Shaun Micheals', index)).toEqual(['Shawn Michaels']);
  });

  it('finds the full name from a surname, offering each person it could be', () => {
    expect(didYouMean('Michales', index)).toEqual(['Shawn Michaels']);
    expect(didYouMean('Ortan', index)).toEqual(['Cowboy Bob Orton', 'Randy Orton']);
  });

  it('offers both people when a name fits two', () => {
    expect(didYouMean('Hardy', index)).toEqual(['Jeff Hardy', 'Matt Hardy']);
  });

  it('stays quiet when the input is too short, too far off, or too vague', () => {
    expect(didYouMean('Cen', index)).toEqual([]);
    expect(didYouMean('Hulk Hogan', index)).toEqual([]);
    expect(didYouMean('John', index)).toEqual([]); // four Johns tie
  });
});
