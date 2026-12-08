import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { loadAllQuestions } from '../../src/content/load';
import { buildCatalog, answerNameSets, distractorNameSets } from '../../src/content/catalog';
import { resolveTiers, loadPopularity } from '../../src/content/rarity';

const all = loadAllQuestions().filter((q) => q.status === 'verified');
// One question per category, easiest first, opening with the Royal Rumble.
all.sort((a, b) => (a.category === 'royal-rumble' ? -1 : 0) - (b.category === 'royal-rumble' ? -1 : 0) || a.difficulty - b.difficulty);
const seen = new Set<string>();
const picked = all.filter((q) => !seen.has(q.category) && seen.add(q.category)).slice(0, 7).sort((a, b) => a.difficulty - b.difficulty);
const catalog = buildCatalog(all);
let pop = {}; try { pop = loadPopularity(); } catch { /* none yet */ }
const questions = picked.map((q) => {
  const tiers = resolveTiers(q, pop);
  return { text: q.text, scope: q.scope, category: q.category, explanation: q.explanation, answers: tiers.map((t) => ({ key: t.entityKey, name: t.name, tier: t.tier })), sets: answerNameSets(q, catalog) };
});
const keys = new Set(questions.flatMap((q) => q.sets.map((s) => s.entityKey)));
const distractors = distractorNameSets(catalog).filter((d) => !keys.has(d.entityKey));
execSync(`npx esbuild scripts/demo/entry.ts --bundle --format=iife --minify --target=es2020 --define:process.env={} --outfile=.cache/demo.js`, { stdio: 'inherit' });
const js = fs.readFileSync('.cache/demo.js', 'utf8');
const font = (f: string) => fs.readFileSync(`src/app/fonts/${f}`).toString('base64');
let html = fs.readFileSync('scripts/demo/page.html', 'utf8');
html = html.replace('/*FONTS*/', `@font-face{font-family:Barlow;font-weight:800;font-style:italic;src:url(data:font/woff2;base64,${font('barlow-condensed-latin-800-italic.woff2')}) format('woff2')}@font-face{font-family:Barlow;font-weight:700;src:url(data:font/woff2;base64,${font('barlow-condensed-latin-700-normal.woff2')}) format('woff2')}@font-face{font-family:Pix;src:url(data:font/woff2;base64,${font('silkscreen-latin-400-normal.woff2')}) format('woff2')}`);
html = html.replace('/*DATA*/', `const DEMO=${JSON.stringify({ questions, distractors }).replace(/</g, '\\u003c')};`).replace('/*JS*/', () => js);
fs.mkdirSync('demo', { recursive: true });
fs.writeFileSync('demo/index.html', html);
console.log('demo/index.html', Math.round(html.length / 1024), 'KB', questions.map((q) => q.category).join(','));
