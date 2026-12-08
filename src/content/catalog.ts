/**
 * Builds the global entity catalogue from question content.
 * The catalogue powers context-aware matching (see game/matcher.ts):
 * every known name is a potential distractor for every other question.
 */
import type { ContentAnswer, ContentQuestion } from './schema';
import { normalize } from '../game/normalize';
import type { NameSet } from '../game/matcher';

export function wikiKey(title: string): string {
  const t = title.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function entityKeyOf(a: Pick<ContentAnswer, 'key' | 'wiki' | 'name'>): string {
  if (a.key) return `k:${a.key}`;
  if (a.wiki) return `w:${wikiKey(a.wiki)}`;
  return `n:${normalize(a.name)}`;
}

export interface CatalogEntity {
  key: string;
  name: string;
  wiki?: string;
  names: Set<string>;
  questions: Set<string>;
}

export interface Catalog {
  entities: Map<string, CatalogEntity>;
}

export function buildCatalog(questions: Pick<ContentQuestion, 'id' | 'answers'>[], extra: NameSet[] = []): Catalog {
  const entities = new Map<string, CatalogEntity>();
  for (const q of questions) {
    for (const a of q.answers) {
      const key = entityKeyOf(a);
      let e = entities.get(key);
      if (!e) entities.set(key, (e = { key, name: a.name, wiki: a.wiki, names: new Set(), questions: new Set() }));
      e.names.add(a.name);
      if (!a.strict) for (const al of a.aliases ?? []) e.names.add(al);
      e.questions.add(q.id);
    }
  }
  for (const x of extra) {
    let e = entities.get(x.entityKey);
    if (!e) entities.set(x.entityKey, (e = { key: x.entityKey, name: x.canonical, names: new Set(), questions: new Set() }));
    e.names.add(x.canonical);
    for (const n of x.names) e.names.add(n);
  }
  return { entities };
}

/** Name sets for one question's answers, widened with catalogue-wide aliases for the same entity. */
export function answerNameSets(q: Pick<ContentQuestion, 'answers'>, catalog: Catalog): NameSet[] {
  return q.answers.map((a) => {
    const key = entityKeyOf(a);
    const names = new Set<string>(a.aliases ?? []);
    const strict = a.strict;
    if (!strict) for (const n of catalog.entities.get(key)?.names ?? []) names.add(n);
    return { entityKey: key, canonical: a.name, names: [...names] };
  });
}

export function distractorNameSets(catalog: Catalog): NameSet[] {
  return [...catalog.entities.values()].map((e) => ({ entityKey: e.key, canonical: e.name, names: [...e.names] }));
}
