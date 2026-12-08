import { ArenaScene } from '../../src/art/scene';
import { browserFactory, type Ctx } from '../../src/art/pixel';
import { buildMatchIndex, matchAnswer, type NameSet } from '../../src/game/matcher';
import { shareText, drawShareCard, iconSvg, tierIconMap, type ShareInput } from '../../src/game/share';
import { MILESTONES, MAX_SCORE, TIER_BY_KEY, milestoneFor, milestoneIndex, stageProgress, type TierKey } from '../../src/game/config';

type Q = { difficulty: number; text: string; scope: string; category: string; explanation: string; answers: { key: string; name: string; tier: TierKey }[]; sets: NameSet[] };
declare const DEMO: { pool: Q[]; questions: Q[]; distractors: NameSet[] };

/** Deal a fresh show: 7 random questions from different categories, easiest first. */
function deal() {
  const pool = [...DEMO.pool].sort(() => Math.random() - 0.5);
  const cats = new Set<string>(); const pick: Q[] = [];
  for (const q of pool) if (pick.length < 7 && !cats.has(q.category)) { cats.add(q.category); pick.push(q); }
  for (const q of pool) if (pick.length < 7 && !pick.includes(q)) pick.push(q);
  DEMO.questions = pick.sort((a, b) => a.difficulty - b.difficulty);
}
deal();
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const results: { tier: TierKey; points: number; answer: string | null; status: string }[] = [];
let score = 0, qi = 0, hype = 0.15, pose: any = 'idle';

// ---- arena
const canvas = $('#arena') as HTMLCanvasElement;
const scene = new ArenaScene(browserFactory());
let W = 0, H = 0;
const resize = () => { const r = canvas.getBoundingClientRect(); const s = Math.max(2, Math.round(r.width / 260)); W = canvas.width = Math.ceil(r.width / s); H = canvas.height = Math.ceil(r.height / s); };
new ResizeObserver(resize).observe(canvas); resize();
const sceneState = () => { const m = milestoneFor(score); const p = stageProgress(score); return { arena: m.key, crowd: m.crowd[0] + (m.crowd[1] - m.crowd[0]) * p, hype, pose, outfit: milestoneIndex(score), belt: score >= 600, reduced }; };
const loop = (t: number) => { const ctx = canvas.getContext('2d') as unknown as Ctx; ctx.imageSmoothingEnabled = false; scene.draw(ctx, W, H, sceneState() as any, t); hype = Math.max(0.15, hype - 0.004); requestAnimationFrame(loop); };
requestAnimationFrame(loop);

function hud() {
  const m = milestoneFor(score);
  $('#score').textContent = String(score);
  $('#venue').textContent = m.venue;
  $('#meter').style.width = `${(score / MAX_SCORE) * 100}%`;
  $('#pips').innerHTML = DEMO.questions.map((_, i) => { const r = results[i]; const c = r ? (r.status === 'correct' ? TIER_BY_KEY[r.tier].color : '#4A4F60') : i === qi ? '#F3EBDD' : 'transparent'; return `<li style="background:${c}"></li>`; }).join('');
}

const panel = $('#panel');
function intro() {
  panel.innerHTML = `<div class="slab center"><p class="poster big">Everyone starts as a jobber</p><p class="dim">7 questions. 25 seconds each. Name any correct answer; the rarer it is, the bigger the push.</p><button class="btn red xl" id="go">Ring the bell</button></div>`;
  $('#go').onclick = () => ask();
}

function ask() {
  const q = DEMO.questions[qi];
  const index = buildMatchIndex(q.sets, DEMO.distractors);
  const tried = new Set<string>();
  pose = 'idle'; hud();
  panel.innerHTML = `<section class="rise"><div class="card"><div class="row"><span class="kick red-t">Match ${qi + 1} of 7</span><span class="cat">${esc(q.category.replace(/-/g, ' '))}</span></div><h2>${esc(q.text)}</h2><p class="scope">${esc(q.scope)}</p></div>
  <div class="timer"><div class="row px"><span id="tl">Time</span><span id="ts">25s</span></div><div class="bar"><div id="tb"></div></div></div>
  <form id="f" class="row gap"><label for="a" class="sr">Your answer</label><input id="a" class="field" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" maxlength="60" placeholder="Type an answer"><button class="btn red">Lock in</button></form>
  <div class="row top"><ul id="rej"></ul><button class="btn ghost sm" id="skip">Skip</button></div></section>`;
  const input = $('#a') as HTMLInputElement; input.focus();
  const end = Date.now() + 25000; let done = false;
  const finish = (status: string, tier: TierKey, points: number, answer: string | null) => { if (done) return; done = true; clearInterval(tick); results[qi] = { status, tier, points, answer }; score += points; outcome(status, tier, points, answer); };
  const tick = setInterval(() => { const left = Math.max(0, end - Date.now()); const s = Math.ceil(left / 1000); const urgent = s <= 5; $('#ts').textContent = `${s}s`; $('#tl').textContent = urgent ? 'Ref is counting!' : 'Time'; $('#tb').style.width = `${(left / 25000) * 100}%`; $('#tb').className = urgent ? 'hot' : ''; if (!left) finish('timeout', 'botch', 0, null); }, 100);
  ($('#f') as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault(); const v = input.value.trim(); if (!v) return;
    const r = matchAnswer(v, index);
    if (r.kind === 'correct') { const a = q.answers.find((x) => x.key === r.entityKey)!; finish('correct', a.tier, TIER_BY_KEY[a.tier].points, a.name); return; }
    const k = v.toLowerCase(); input.value = '';
    if (tried.has(k)) return; tried.add(k);
    $('#rej').insertAdjacentHTML('beforeend', `<li><s>${esc(v)}</s> · ${r.reason === 'ambiguous' ? 'Be more specific' : 'Not on the list'}</li>`);
    input.focus();
  };
  $('#skip').onclick = () => finish('skipped', 'botch', 0, null);
}

function outcome(status: string, tier: TierKey, points: number, answer: string | null) {
  const before = milestoneIndex(score - points); const promoted = milestoneIndex(score) > before ? MILESTONES[milestoneIndex(score)].venue : null;
  const t = TIER_BY_KEY[tier];
  if (status === 'correct') { pose = points >= 65 ? 'celebrate' : 'flex'; hype = Math.min(1, 0.4 + points / 120); if (!reduced) scene.burst(points >= 85 ? 'fireworks' : points >= 45 ? 'confetti' : 'flashes', points / 100); }
  else pose = 'slump';
  if (promoted && !reduced) setTimeout(() => scene.burst('pyro'), 400);
  hud();
  const last = qi === 6;
  panel.innerHTML = `<section class="slab center">${status === 'correct' ? `<p class="kick">${t.pick}</p><p class="poster huge slam">${esc(answer!)}</p><p><span class="chip solo" style="background:${t.color};color:${t.ink}">${t.name} push +${points}</span></p><p class="dim small">Points reflect how rarely players name an answer, not how great the wrestler is.</p>` : `<p class="poster huge slam">${status === 'timeout' ? '1, 2, 3!' : 'Skipped'}</p><p class="dim">No points. All the answers are revealed after the show.</p>`}
  ${promoted ? `<p class="promo">Promoted to ${promoted}</p>` : ''}<div><button class="btn red xl" id="nx">${last ? 'See the results' : 'Next match'}</button></div></section>`;
  ($('#nx') as HTMLButtonElement).focus();
  $('#nx').onclick = () => { if (last) final(); else { qi++; ask(); } };
}

function final() {
  qi = 7; const m = milestoneFor(score); pose = score >= 450 ? 'celebrate' : 'taunt'; hud();
  const input: ShareInput = { head: 'JOBBER Demo Show', label: 'Demo show', score, matches: results.map((r) => ({ tier: r.status === 'correct' ? r.tier : 'botch', points: r.points })) };
  const share = shareText(input);
  const tiles = input.matches.map((mt, i) => { const t = TIER_BY_KEY[mt.tier];
    return `<li class="tile" aria-label="Match ${i + 1}: ${t.pick}${mt.points ? `, ${mt.points} points` : ''}"><span class="tb" style="background:${t.color}">${iconSvg(tierIconMap(mt.tier), t.ink, 24)}</span><span class="tp">${mt.points ? `+${mt.points}` : '-'}</span></li>`; }).join('');
  panel.innerHTML = `<section class="rise"><div class="slab center"><div class="banner"><p class="kick cream">Demo show</p><h2 class="poster big">${score === MAX_SCORE ? 'Perfect Show' : m.rank}</h2></div>
  <p class="poster huge gold">${score}<span class="dim small"> / ${MAX_SCORE}</span></p><ol class="tiles">${tiles}</ol>
  <p class="btns"><button class="btn red" id="sh">Share image</button> <button class="btn cream" id="cp">Copy text</button> <button class="btn ghost" id="again">Play again</button></p></div>
  <h3 class="poster mid">The card</h3><ol class="list">${DEMO.questions.map((q, i) => { const r = results[i]; const t = TIER_BY_KEY[r.status === 'correct' ? r.tier : 'botch'];
    return `<li class="slab"><details><summary><b>${esc(q.text)}</b><span class="chip" style="background:${t.color};color:${t.ink}">${t.name} +${r.points}</span><br><span class="dim">${r.answer ? `You said <b>${esc(r.answer)}</b>` : r.status === 'skipped' ? 'Skipped' : 'Time ran out'}</span></summary>
    <p class="dim">${esc(q.explanation)}</p><ul class="ans">${[...q.answers].sort((a, b) => TIER_BY_KEY[b.tier].points - TIER_BY_KEY[a.tier].points || a.name.localeCompare(b.name)).map((a) => `<li><span>${esc(a.name)}</span><span class="chip" style="background:${TIER_BY_KEY[a.tier].color};color:${TIER_BY_KEY[a.tier].ink}">${TIER_BY_KEY[a.tier].name}</span></li>`).join('')}</ul></details></li>`; }).join('')}</ol>
  <p class="dim small">Rarity tiers are editor estimates. Tap a question to see every accepted answer.</p></section>`;
  $('#cp').onclick = () => navigator.clipboard.writeText(share).then(() => ($('#cp').textContent = 'Copied'), () => ($('#cp').textContent = 'Copy blocked'));
  $('#sh').onclick = async () => {
    const c = document.createElement('canvas'); c.width = c.height = 1080;
    await document.fonts.ready;
    drawShareCard(c.getContext('2d')!, input, { display: 'Barlow', pixel: 'Pix' });
    const blob: Blob | null = await new Promise((res) => c.toBlob(res, 'image/png'));
    const file = blob && new File([blob], 'jobber-result.png', { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: share }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    showImage(c.toDataURL('image/png'));
  };
  $('#again').onclick = () => { deal(); score = 0; qi = 0; results.length = 0; intro(); hud(); };
}

/** Fallback when the share sheet is unavailable (e.g. inside an embedded frame): show the card to save by hand. */
function showImage(src: string) {
  const d = document.createElement('div'); d.className = 'modal'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Result image');
  d.innerHTML = `<div class="slab center"><img src="${src}" alt="JOBBER result card"><p class="dim small">Press and hold (or right-click) the image to save it.</p><button class="btn cream" id="mx">Close</button></div>`;
  document.body.append(d); const close = () => d.remove();
  (d.querySelector('#mx') as HTMLElement).onclick = close; d.onclick = (e) => { if (e.target === d) close(); };
  (d.querySelector('#mx') as HTMLElement).focus();
}

hud(); intro();
