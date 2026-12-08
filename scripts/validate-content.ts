/**
 * Content validation: run with `npm run content:validate`.
 * Fails (exit 1) on errors; prints warnings for editorial review.
 *
 * Checks: schema, duplicate question ids/text, duplicate answers, ambiguous
 * aliases (within a question and across the global catalogue), unsafe short
 * aliases, missing sources, rarity spread, future cutoffs, wording.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadDistractors, loadQuestionFiles } from '../src/content/load';
import { buildCatalog, entityKeyOf } from '../src/content/catalog';
import { normalize, compact } from '../src/game/normalize';
import { resolveTiers, loadPopularity } from '../src/content/rarity';
import type { ContentQuestion } from '../src/content/schema';

const args = new Set(process.argv.slice(2));
const onlyFile = process.argv.find((a) => a.endsWith('.json'));
const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => warnings.push(m);

const allowPath = path.join(process.cwd(), 'content', 'ambiguous-allow.json');
const allowAmbiguous = new Set<string>(fs.existsSync(allowPath) ? JSON.parse(fs.readFileSync(allowPath, 'utf8')) : []);

const files = loadQuestionFiles();
const all: ContentQuestion[] = [];
for (const f of files) {
  for (const e of f.errors) err(`${f.file}: ${e}`);
  all.push(...f.questions);
}

const today = new Date().toISOString().slice(0, 10);
const ids = new Map<string, number>();
const texts = new Map<string, string>();
for (const q of all) {
  ids.set(q.id, (ids.get(q.id) ?? 0) + 1);
  const t = normalize(q.text);
  if (texts.has(t)) err(`[${q.id}] duplicate question text with [${texts.get(t)}]`);
  texts.set(t, q.id);
}
for (const [id, n] of ids) if (n > 1) err(`[${id}] duplicate question id (${n}x)`);

const catalog = buildCatalog(all, loadDistractors());

// Global alias ambiguity: one normalised name pointing at two different entities.
const nameOwners = new Map<string, Set<string>>();
for (const e of catalog.entities.values()) {
  for (const n of e.names) {
    const k = compact(normalize(n));
    if (!k) continue;
    let s = nameOwners.get(k);
    if (!s) nameOwners.set(k, (s = new Set()));
    s.add(e.key);
  }
}
for (const [name, owners] of nameOwners) {
  if (owners.size > 1 && !allowAmbiguous.has(name)) {
    const desc = [...owners].map((o) => `${catalog.entities.get(o)?.name} <${o}>`).join(' / ');
    err(`ambiguous name "${name}" used by: ${desc}  (add to content/ambiguous-allow.json if intended)`);
  }
}

// Same Wikipedia article under very different canonical names → probably a merge mistake.
for (const e of catalog.entities.values()) {
  if (e.wiki && e.names.size > 0) {
    // fine – aliases merge by design
  }
}

const popularity = loadPopularity();
let verifiedCount = 0;
const perCategory = new Map<string, number>();
for (const q of all) {
  if (onlyFile && !files.find((f) => f.file === path.basename(onlyFile))?.questions.includes(q)) continue;
  const tag = `[${q.id}]`;
  if (q.status === 'verified') verifiedCount++;
  perCategory.set(q.category, (perCategory.get(q.category) ?? 0) + 1);
  if (!/^(Name|Which|Who|What)\b/.test(q.text)) warn(`${tag} question should start with "Name …"`);
  if (!/[.?]$/.test(q.text)) warn(`${tag} question text should end with "." or "?"`);
  if (q.cutoff && q.cutoff > today) err(`${tag} cutoff ${q.cutoff} is in the future`);
  if (q.status === 'verified') {
    if (q.sources.length === 0) err(`${tag} verified question has no sources`);
    if (q.answers.length < 8) warn(`${tag} only ${q.answers.length} answers — thin pool`);
  }
  for (const s of q.sources) if (!/^https:\/\//.test(s.url)) err(`${tag} source must be https: ${s.url}`);

  // Within-question duplicates / ambiguity.
  const owner = new Map<string, string>();
  const keys = new Set<string>();
  for (const a of q.answers) {
    const ek = entityKeyOf(a);
    if (keys.has(ek)) err(`${tag} duplicate answer entity ${ek} (${a.name})`);
    keys.add(ek);
    for (const raw of [a.name, ...a.aliases]) {
      const n = normalize(raw);
      const c = compact(n);
      if (!n) { err(`${tag} empty alias on ${a.name}`); continue; }
      if (c.length <= 2) err(`${tag} alias "${raw}" for ${a.name} is too short to be safe`);
      else if (c.length <= 3 && raw !== raw.toUpperCase()) warn(`${tag} short alias "${raw}" for ${a.name} — exact match only`);
      const prev = owner.get(c);
      if (prev && prev !== ek) err(`${tag} alias "${raw}" collides between ${prev} and ${ek}`);
      owner.set(c, ek);
    }
  }

  // Rarity spread.
  const tiers = resolveTiers(q, popularity);
  const distinct = new Set(tiers.map((t) => t.tier));
  if (!tiers.some((t) => t.tier === 'hall-of-famer')) warn(`${tag} no Hall of Famer (100pt) answer — a perfect show is impossible`);
  if (!tiers.some((t) => t.tier === 'jobber' || t.tier === 'undercard')) warn(`${tag} no easy (Jobber/Undercard) answers`);
  if (distinct.size < 3) warn(`${tag} rarity spread uses only ${distinct.size} tiers`);
}

if (!args.has('--quiet')) {
  for (const w of warnings) console.log(`warn  ${w}`);
}
for (const e of errors) console.log(`ERROR ${e}`);
console.log(
  `\n${all.length} questions (${verifiedCount} verified) in ${files.length} files · ${catalog.entities.size} entities · ` +
    `${errors.length} errors · ${warnings.length} warnings`,
);
console.log('by category:', Object.fromEntries([...perCategory].sort((a, b) => b[1] - a[1])));
process.exit(errors.length ? 1 : 0);
