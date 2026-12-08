/**
 * Fetches 12 months of English Wikipedia page views for every answer that names a
 * `wiki` article and writes content/popularity.json (wikiKey -> views). Rarity tiers
 * are then derived per question in src/content/rarity.ts. Cached, polite, resumable.
 *   npx tsx scripts/estimate-rarity.ts
 */
import fs from 'node:fs';
import { loadAllQuestions } from '../src/content/load';
import { wikiKey } from '../src/content/catalog';

const OUT = 'content/popularity.json';
const pop: Record<string, number> = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const titles = new Map<string, string>();
for (const q of loadAllQuestions()) for (const a of q.answers) if (a.wiki) titles.set(wikiKey(a.wiki), a.wiki);
const todo = [...titles].filter(([k]) => !(k in pop));
const end = new Date();
end.setUTCDate(1);
const start = new Date(end);
start.setUTCFullYear(end.getUTCFullYear() - 1);
const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '') + '00';
console.log(`${titles.size} articles, ${todo.length} to fetch`);

async function views(title: string): Promise<number | null> {
  const t = encodeURIComponent(title.replace(/ /g, '_'));
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${t}/monthly/${ymd(start)}/${ymd(end)}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'JOBBER-content-tool/0.1 (wrestling trivia rarity estimates)' } });
    if (r.status === 404) return null;
    if (r.ok) return ((await r.json()) as { items: { views: number }[] }).items.reduce((s, i) => s + i.views, 0);
    await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
  }
  return null;
}

const missing: string[] = [];
for (let i = 0; i < todo.length; i += 4) {
  await Promise.all(
    todo.slice(i, i + 4).map(async ([k, title]) => {
      const v = await views(title);
      if (v === null) missing.push(title);
      else pop[k] = v;
    }),
  );
  await new Promise((res) => setTimeout(res, 300));
}
fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(pop).sort()), null, 0).replace(/,"/g, ',\n"'));
console.log(`wrote ${Object.keys(pop).length} entries; not found: ${missing.length ? missing.join(' | ') : 'none'}`);
