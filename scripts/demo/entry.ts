import { ArenaScene } from '../../src/art/scene';
import { browserFactory, type Ctx } from '../../src/art/pixel';
import { BADGES, ICON_COLORS, runs } from '../../src/art/icons';
import { buildMatchIndex, matchAnswer, type NameSet } from '../../src/game/matcher';
import { shareText, drawShareCard, iconSvg, tierIconMap, type ShareInput, type ShareMatch } from '../../src/game/share';
import { dealShow, dealChecksum, decodeChallenge, encodeChallenge, msToNextShow, showNumber, type ShowKind } from '../../src/game/challenge';
import { recordShow, statsFor, streaks, DEMO_EXCLUDED_TROPHIES, type MatchResult, type Rival, type ShowMode } from '../../src/game/career';
import { ACHIEVEMENTS, type Achievement } from '../../src/game/achievements';
import { MILESTONES, MAX_SCORE, TIERS, TIER_BY_KEY, milestoneFor, milestoneIndex, stageProgress, type TierKey } from '../../src/game/config';
import { store } from './store';
import { buildSuggestIndex, suggest, type Suggestion } from '../../src/game/suggest';
import { sfx, setSound, soundOn } from '../../src/lib/sound';
import { UI_ICONS } from '../../src/art/icons';

type Q = { id: string; difficulty: number; text: string; scope: string; category: string; explanation: string; answers: { key: string; name: string; tier: TierKey }[]; sets: NameSet[] };
declare const DEMO: { pool: Q[]; distractors: NameSet[]; lineup: Record<string, string[]> };

// ---- which questions a show uses
const BY_ID = new Map(DEMO.pool.map((q) => [q.id, q]));
/** Show n's questions: the planned lineup when there is one, otherwise a seeded deal. */
function dailyQuestions(n: number): Q[] {
  const planned = DEMO.lineup[String(n)]?.map((id) => BY_ID.get(id));
  return planned?.every(Boolean) ? (planned as Q[]) : dealShow(DEMO.pool, 'daily', n);
}
/** Dark Matches never use a question planned for show `today` or later, so they can't spoil a daily show. */
function darkPool(today: number): Q[] {
  const ahead = new Set(Object.entries(DEMO.lineup).filter(([n]) => Number(n) >= today).flatMap(([, ids]) => ids));
  return DEMO.pool.filter((q) => !ahead.has(q.id));
}
/** A dark code's questions. The pool grows as shows air, so try the pool as it stood on each earlier day. */
function darkQuestions(n: number, check: number): Q[] {
  for (let d = showNumber(); d >= 1; d--) {
    const qs = dealShow(darkPool(d), 'dark', n);
    if (dealChecksum(qs) === check) return qs;
  }
  return dealShow(darkPool(showNumber()), 'dark', n);
}

interface Show {
  mode: ShowMode;
  kind: ShowKind;
  n: number;
  questions: Q[];
  rival?: Rival;
  recorded?: boolean;
}

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pad = (n: number) => String(n).padStart(3, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const results: MatchResult[] = [];
let show: Show | null = null;
let score = 0, qi = 0, hype = 0.15, pose: any = 'idle';
const SUGGEST = buildSuggestIndex([...DEMO.pool.flatMap((q) => q.sets), ...DEMO.distractors]);
const TROPHIES = ACHIEVEMENTS.filter((a) => !DEMO_EXCLUDED_TROPHIES.includes(a.key));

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
  $('#pips').innerHTML = Array.from({ length: 7 }, (_, i) => { const r = results[i]; const live = show && i === qi && !r; const c = r && (r.status !== 'timeout' || i < qi) ? (r.status === 'correct' ? TIER_BY_KEY[r.tier].color : '#4A4F60') : live ? '#F3EBDD' : 'transparent'; return `<li style="background:${c}"></li>`; }).join('');
}
const label = (s: string) => ($('#showlabel').textContent = s);
const showLabel = (s: Show) => (s.mode === 'daily' ? `Today's Show #${pad(s.n)}` : s.mode === 'dark' ? 'Dark Match' : 'Challenge');

// ---- small renderers
const fromT = (t: string): ShareMatch[] => [...t].map((ch) => { const tier = TIERS[Number(ch)] ?? TIERS[0]; return { tier: tier.key, points: tier.points }; });
const matchesOf = (rs: MatchResult[]): ShareMatch[] => rs.map((r) => ({ tier: r.status === 'correct' ? r.tier : 'botch', points: r.points }));
function tilesHtml(ms: ShareMatch[], small = false) {
  return `<ol class="tiles${small ? ' sm' : ''}">${ms.map((mt, i) => { const t = TIER_BY_KEY[mt.tier];
    return `<li class="tile" aria-label="Match ${i + 1}: ${t.pick}${mt.points ? `, ${mt.points} points` : ''}"><span class="tb" style="background:${t.color}">${iconSvg(tierIconMap(mt.tier), t.ink, 24)}</span><span class="tp">${mt.points ? `+${mt.points}` : '-'}</span></li>`; }).join('')}</ol>`;
}
function badgeSvg(art: string, size: number) {
  const map = BADGES[art];
  const rects = runs(map, (ch) => { const c = ICON_COLORS[ch]; return c === 'currentColor' ? '#F3EBDD' : c; }).map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${r.color}"/>`).join('');
  return `<svg viewBox="0 0 ${map[0].length} ${map.length}" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
const unlockHtml = (a: Achievement) => `<div class="unlock rise">${badgeSvg(a.art, 44)}<div><span class="px">Trophy unlocked</span><b>${esc(a.name)}</b><span>${esc(a.description)}</span></div></div>`;

// ---- countdown to the next show (updates any #cd on screen)
function countdown() {
  const el = document.getElementById('cd');
  if (!el) return;
  const ms = msToNextShow();
  if (ms < 1000 && !show) { home(); return; }
  const s = Math.floor(ms / 1000);
  el.textContent = `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
setInterval(countdown, 1000);

const panel = $('#panel');
function view(html: string) { panel.innerHTML = html; window.scrollTo({ top: 0 }); countdown(); }

// ---- home
function home() {
  sfx.bed(0); show = null; results.length = 0; score = 0; qi = 0; pose = 'idle'; label(`Show #${pad(showNumber())}`); hud();
  const c = store.get(); const n = showNumber(); const day = c.days[String(n)];
  const resume = !day && c.lastDaily?.n === n && c.lastDaily.results.length > 0;
  const st = streaks(c.days, n);
  const got = TROPHIES.filter((a) => c.trophies[a.key]).length;
  view(`<div class="slab center"><p class="kick red-t">Today's Show #${pad(n)}</p>
  ${day ? `<p class="poster big">You scored ${day.score}</p>${tilesHtml(fromT(day.t))}<p class="dim">Next show in <b id="cd">--:--:--</b></p><p class="btns"><button class="btn cream" id="see">See results</button></p>`
    : resume ? `<p class="poster big">Show in progress</p><p class="dim">Pick up at match ${Math.min(7, c.lastDaily!.results.length + 1)}. The match you left counts as a timeout.</p><button class="btn red xl" id="go">Resume show</button>`
    : `<p class="poster big">Everyone starts as a jobber</p><p class="dim">Seven questions, the same for everyone today. 25 seconds each. Name any correct answer: the rarer it is, the bigger the push.</p><button class="btn red xl" id="go">Ring the bell</button>`}
  ${st.current ? `<p class="small dim">Streak: <b class="gold">${st.current} day${st.current === 1 ? '' : 's'}</b></p>` : ''}</div>
  <div class="menu">
    <button class="mbtn" id="dk"><b>Dark Match</b><span>A random bonus show. Doesn't affect your streak.</span></button>
    <button class="mbtn" id="ch"><b>Accept a challenge</b><span>Enter a friend's code and play their exact show.</span></button>
    <button class="mbtn" id="cr"><b>Career Record</b><span>${c.shows ? `${c.shows} show${c.shows === 1 ? '' : 's'} · best ${c.best}` : 'No shows yet'}</span></button>
    <button class="mbtn" id="tc"><b>Trophy Cabinet</b><span>${got} of ${TROPHIES.length} unlocked</span></button>
  </div>`);
  if (day) $('#see').onclick = () => replayDaily();
  else $('#go').onclick = () => start({ mode: 'daily', kind: 'daily', n, questions: dailyQuestions(n), rival: resume ? c.lastDaily!.rival : undefined }, resume ? c.lastDaily!.results : undefined);
  $('#dk').onclick = () => darkMatch();
  $('#ch').onclick = () => challengeEntry();
  $('#cr').onclick = () => careerView();
  $('#tc').onclick = () => trophyView();
}

function darkMatch() {
  const n = 1 + Math.floor(Math.random() * ((1 << 20) - 1));
  start({ mode: 'dark', kind: 'dark', n, questions: dealShow(darkPool(showNumber()), 'dark', n) });
}

/** Re-open today's finished show (optionally against a challenger) without replaying it. */
function replayDaily(rival?: Show['rival']) {
  const c = store.get(); const n = showNumber();
  if (!c.lastDaily || c.lastDaily.n !== n) return home();
  show = { mode: 'daily', kind: 'daily', n, questions: dailyQuestions(n), rival: rival ?? c.lastDaily.rival, recorded: true };
  results.length = 0; results.push(...c.lastDaily.results); score = results.reduce((s, r) => s + r.points, 0); qi = 7; label(showLabel(show));
  final();
}

// ---- challenges
function challengeEntry(prefill = '') {
  label('Challenge');
  view(`<div class="slab"><h2 class="poster mid">Accept a challenge</h2><p class="dim">Type the 10-character code your friend shared. You'll play their exact seven questions, then see how you compare.</p>
  <form id="cf" class="row gap"><label for="code" class="sr">Challenge code</label><input id="code" class="field" placeholder="e.g. 7K2QX-M9D4A" maxlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(prefill)}"><button class="btn red">Play</button></form>
  <p id="cerr" class="err" role="alert"></p><button class="btn ghost sm" id="bk">Back</button></div>`);
  const input = $('#code') as HTMLInputElement; input.focus();
  $('#bk').onclick = () => home();
  ($('#cf') as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault();
    const c = decodeChallenge(input.value);
    const today = showNumber();
    if (!c) { $('#cerr').textContent = "That code doesn't look right. It's 10 letters and numbers, like 7K2QX-M9D4A."; return; }
    if (c.kind === 'daily' && c.n > today) { $('#cerr').textContent = "That code is for a show that hasn't happened yet."; return; }
    const questions = c.kind === 'daily' ? dailyQuestions(c.n) : darkQuestions(c.n, c.check);
    const rival = { tiers: c.tiers, score: c.tiers.reduce((s, t) => s + TIER_BY_KEY[t].points, 0), mismatch: dealChecksum(questions) !== c.check };
    const career = store.get();
    if (c.kind === 'daily' && c.n === today && career.days[String(today)]) return replayDaily(rival);
    const mode: ShowMode = c.kind === 'daily' && c.n === today ? 'daily' : 'challenge';
    const s: Show = { mode, kind: c.kind, n: c.n, questions, rival };
    const resume = mode === 'daily' && career.lastDaily?.n === today ? career.lastDaily.results : undefined;
    label(showLabel(s));
    view(`<div class="slab center"><p class="kick red-t">${c.kind === 'daily' ? `${c.n === today ? "Today's Show" : 'Show'} #${pad(c.n)}` : 'Dark Match'} challenge</p><p class="poster big">Score to beat: <span class="gold">${rival.score}</span></p>
    ${rival.mismatch ? `<p class="dim small">This code was made with a different set of questions, so some matches may differ. Scores still compare.</p>` : ''}
    ${mode === 'daily' ? `<p class="dim small">This is today's show, so it counts as your Today's Show.</p>` : ''}
    <button class="btn red xl" id="go">${resume ? 'Resume show' : 'Ring the bell'}</button> <button class="btn ghost" id="bk">Back</button></div>`);
    $('#go').onclick = () => start(s, resume);
    $('#bk').onclick = () => home();
  };
}

// ---- the show
function start(s: Show, resume?: MatchResult[]) {
  show = s; results.length = 0; if (resume) results.push(...resume);
  score = results.reduce((t, r) => t + r.points, 0); qi = results.length; hype = 0.15; pose = 'idle';
  label(showLabel(s));
  if (qi >= 7) final(); else { if (qi === 0) sfx.bell(); ask(); }
}

/** Today's Show is saved as each question appears, so reloading can't buy a second try. */
function saveDailyProgress() {
  if (show?.mode !== 'daily') return;
  const c = store.get(); c.lastDaily = { n: show.n, results: results.map((r) => ({ ...r })), ...(show.rival ? { rival: show.rival } : {}) }; store.save();
}

function ask() {
  const s = show!; const q = s.questions[qi];
  const index = buildMatchIndex(q.sets, DEMO.distractors);
  const tried = new Set<string>();
  results[qi] = { status: 'timeout', tier: 'botch', points: 0, answer: null };
  saveDailyProgress();
  pose = 'idle'; hud();
  view(`<section class="rise"><div class="card"><div class="row"><span class="kick red-t">Match ${qi + 1} of 7</span><span class="cat">${esc(q.category.replace(/-/g, ' '))}</span></div><h2>${esc(q.text)}</h2><p class="scope">${esc(q.scope)}</p></div>
  <div class="timer"><div class="row px"><span id="tl">Time</span><span id="ts">25s</span></div><div class="bar"><div id="tb"></div></div></div>
  <ul id="sug" class="sug" role="listbox" aria-label="Suggestions" aria-orientation="horizontal"></ul>
  <form id="f" class="row gap"><label for="a" class="sr">Your answer</label><input id="a" class="field" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sug" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" maxlength="60" placeholder="Type an answer"><button class="btn red">Lock in</button></form>
  <p class="hint">Suggestions include every name in JOBBER, right or wrong, so they only help with spelling.</p>
  <div class="row top"><ul id="rej"></ul><button class="btn ghost sm" id="skip">Skip</button></div></section>`);
  const input = $('#a') as HTMLInputElement;
  // On phones, bring the question to the top so it, the suggestion bar and the box all sit above the keyboard.
  if (innerHeight < 900) panel.scrollIntoView({ block: 'start' });
  input.focus({ preventScroll: innerHeight < 900 });
  const list = $('#sug');
  let opts: Suggestion[] = []; let active = -1;
  const paint = () => {
    input.setAttribute('aria-expanded', String(opts.length > 0));
    list.innerHTML = opts.map((o, i) => `<li role="option" id="sug-${i}" aria-selected="${i === active}">${esc(o.value)}${o.canonical !== o.value ? ` <small>${esc(o.canonical)}</small>` : ''}</li>`).join('');
    if (active >= 0) input.setAttribute('aria-activedescendant', `sug-${active}`); else input.removeAttribute('aria-activedescendant');
  };
  const close = () => { opts = []; active = -1; paint(); };
  const pick = (i: number) => { input.value = opts[i].value; close(); ($('#f') as HTMLFormElement).requestSubmit(); };
  input.oninput = () => { opts = suggest(input.value, SUGGEST); active = -1; paint(); };
  input.onkeydown = (e) => {
    if (!opts.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % opts.length; paint(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + opts.length) % opts.length; paint(); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape') close();
  };
  list.onpointerdown = (e) => { const li = (e.target as HTMLElement).closest('li'); if (!li) return; e.preventDefault(); pick(Number(li.id.slice(4))); };
  sfx.bed(sceneState().crowd);
  let lastSec = 26;
  const end = Date.now() + 25000; let done = false;
  const finish = (status: MatchResult['status'], tier: TierKey, points: number, answer: string | null) => {
    if (done) return; done = true; clearInterval(tick);
    close(); results[qi] = { status, tier, points, answer }; score += points; saveDailyProgress();
    if (status === 'correct') sfx.correct(points); else if (status === 'timeout') sfx.timeout(); else sfx.skip();
    outcome(status, tier, points, answer);
  };
  const tick = setInterval(() => { const left = Math.max(0, end - Date.now()); const sec = Math.ceil(left / 1000); const urgent = sec <= 5; if (sec !== lastSec) { lastSec = sec; if (urgent && sec > 0) sfx.tick(sec); } $('#ts').textContent = `${sec}s`; $('#tl').textContent = urgent ? 'Ref is counting!' : 'Time'; $('#tb').style.width = `${(left / 25000) * 100}%`; $('#tb').className = urgent ? 'hot' : ''; if (!left) finish('timeout', 'botch', 0, null); }, 100);
  ($('#f') as HTMLFormElement).onsubmit = (e) => {
    e.preventDefault(); const v = input.value.trim(); if (!v) return;
    const r = matchAnswer(v, index);
    if (r.kind === 'correct') { const a = q.answers.find((x) => x.key === r.entityKey)!; finish('correct', a.tier, TIER_BY_KEY[a.tier].points, a.name); return; }
    const k = v.toLowerCase(); input.value = ''; close(); sfx.wrong();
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
  if (promoted) sfx.promote();
  hud();
  const last = qi === 6;
  view(`<section class="slab center">${status === 'correct' ? `<p class="kick">${t.pick}</p><p class="poster huge slam">${esc(answer!)}</p><p><span class="chip solo" style="background:${t.color};color:${t.ink}">${t.name} push +${points}</span></p><p class="dim small">Points reflect how rarely players name an answer, not how great the wrestler is.</p>` : `<p class="poster huge slam">${status === 'timeout' ? '1, 2, 3!' : 'Skipped'}</p><p class="dim">No points. All the answers are revealed after the show.</p>`}
  ${promoted ? `<p class="promo">Promoted to ${promoted}</p>` : ''}<div><button class="btn red xl" id="nx">${last ? 'See the results' : 'Next match'}</button></div></section>`);
  ($('#nx') as HTMLButtonElement).focus();
  $('#nx').onclick = () => { if (last) final(); else { qi++; ask(); } };
}

function final() {
  const s = show!; const fresh = !s.recorded; qi = 7; const m = milestoneFor(score); pose = score >= 450 ? 'celebrate' : 'taunt'; hud();
  const c = store.get();
  const won = s.rival ? score > s.rival.score : undefined;
  let unlocked: Achievement[] = [];
  if (!s.recorded && !(s.mode === 'daily' && c.days[String(s.n)])) {
    unlocked = recordShow(c, { mode: s.mode, n: s.n, results: results.map((r) => ({ ...r })), categories: s.questions.map((q) => q.category), won, rival: s.rival }, showNumber(), new Date().toISOString());
    store.save();
  }
  s.recorded = true;
  if (fresh) { sfx.results(score); if (unlocked.length) setTimeout(() => sfx.trophy(), 2600); }
  const code = encodeChallenge({ kind: s.kind, n: s.n, tiers: results.map((r) => (r.status === 'correct' ? r.tier : 'botch')), check: dealChecksum(s.questions) });
  const input: ShareInput = { head: s.mode === 'daily' ? `JOBBER #${pad(s.n)}` : s.mode === 'dark' ? 'JOBBER Dark Match' : 'JOBBER Challenge', label: s.mode === 'daily' ? `Show #${pad(s.n)}` : showLabel(s), score, matches: matchesOf(results), code };
  const share = shareText(input);
  const verdict = s.rival ? (score > s.rival.score ? 'You win!' : score === s.rival.score ? 'A draw' : 'They win this one') : '';
  view(`<section class="rise"><div class="slab center"><div class="banner"><p class="kick cream">${esc(showLabel(s))}</p><h2 class="poster big">${score === MAX_SCORE ? 'Perfect Show' : m.rank}</h2></div>
  <p class="poster huge gold">${score}<span class="dim small"> / ${MAX_SCORE}</span></p>
  ${s.rival ? `<div class="vs"><p class="poster mid">${verdict}</p><div class="vsrow"><span class="px">You · ${score}</span>${tilesHtml(input.matches, true)}</div><div class="vsrow"><span class="px">Them · ${s.rival.score}</span>${tilesHtml(s.rival.tiers.map((t) => ({ tier: t, points: TIER_BY_KEY[t].points })), true)}</div></div>` : tilesHtml(input.matches)}
  ${unlocked.map(unlockHtml).join('')}
  <p class="small dim">Your challenge code. Friends enter it under <b>Accept a challenge</b> to play these exact questions:</p><p><span class="codebox" id="code">${code}</span></p>
  <p class="btns"><button class="btn red" id="sh">Share image</button> <button class="btn cream" id="cp">Copy text</button></p>
  <p class="btns"><button class="btn ghost" id="dk">Dark Match</button> <button class="btn ghost" id="hm">Home</button></p>
  ${s.mode === 'daily' ? `<p class="small dim">Next show in <b id="cd">--:--:--</b></p>` : ''}</div>
  <h3 class="poster mid">The card</h3><ol class="list">${s.questions.map((q, i) => { const r = results[i]; const t = TIER_BY_KEY[r.status === 'correct' ? r.tier : 'botch'];
    return `<li class="slab"><details><summary><b>${esc(q.text)}</b><span class="chip" style="background:${t.color};color:${t.ink}">${t.name} +${r.points}</span><br><span class="dim">${r.answer ? `You said <b>${esc(r.answer)}</b>` : r.status === 'skipped' ? 'Skipped' : 'Time ran out'}</span></summary>
    <p class="dim">${esc(q.explanation)}</p><ul class="ans">${[...q.answers].sort((a, b) => TIER_BY_KEY[b.tier].points - TIER_BY_KEY[a.tier].points || a.name.localeCompare(b.name)).map((a) => `<li><span>${esc(a.name)}</span><span class="chip" style="background:${TIER_BY_KEY[a.tier].color};color:${TIER_BY_KEY[a.tier].ink}">${TIER_BY_KEY[a.tier].name}</span></li>`).join('')}</ul></details></li>`; }).join('')}</ol>
  <p class="dim small">Rarity tiers come from how often each answer's Wikipedia page is viewed, adjusted by an editor. Tap a question to see every accepted answer.</p></section>`);
  $('#cp').onclick = () => navigator.clipboard.writeText(share).then(() => ($('#cp').textContent = 'Copied'), () => ($('#cp').textContent = 'Copy blocked'));
  $('#sh').onclick = async () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1080;
    await document.fonts.ready;
    drawShareCard(cv.getContext('2d')!, input, { display: 'Barlow', pixel: 'Pix' });
    const blob: Blob | null = await new Promise((res) => cv.toBlob(res, 'image/png'));
    const file = blob && new File([blob], 'jobber-result.png', { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: share }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    showImage(cv.toDataURL('image/png'));
  };
  $('#dk').onclick = () => darkMatch();
  $('#hm').onclick = () => home();
}

// ---- Career Record
function careerView() {
  label('Career Record');
  const c = store.get(); const st = streaks(c.days, showNumber());
  const answers = TIERS.map((t) => ({ t, n: c.tiers[t.key] })).reverse();
  const max = Math.max(1, ...answers.map((a) => a.n));
  const where = store.kind() === 'device' ? 'Saved on this device.' : store.kind() === 'account' ? 'Saved to your Claude account.' : "This browser won't let the page save, so your record lasts until you close it.";
  const stat = (v: string | number, k: string) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`;
  view(`<section class="rise"><div class="slab"><h2 class="poster mid">Career Record</h2>
  <div class="stats">${stat(c.shows, 'Shows')}${stat(c.best, 'Best score')}${stat(c.shows ? Math.round(c.total / c.shows) : 0, 'Average')}${stat(st.current, 'Streak')}${stat(st.longest, 'Best streak')}${stat(`${c.challengeWins}/${c.challenges}`, 'Challenges won')}</div>
  <h3 class="poster sm-h">Your answers by rarity</h3>
  <ul class="tbars">${answers.map(({ t, n }) => `<li class="tbar"><span class="tname"><span class="ticon" style="background:${t.color}">${iconSvg(tierIconMap(t.key), t.ink, 12)}</span>${t.pick}</span><span class="track"><span class="fill" style="width:${(n / max) * 100}%;background:${t.color}"></span></span><b>${n}</b></li>`).join('')}</ul>
  <p class="small dim">Shows played: ${c.daily} Today's Show${c.daily === 1 ? '' : 's'}, ${c.dark} Dark Match${c.dark === 1 ? '' : 'es'}, ${c.challenges} challenge${c.challenges === 1 ? '' : 's'}. ${where}</p>
  <p class="btns"><button class="btn ghost" id="bk">Back</button> <button class="btn ghost sm" id="rs">Reset record</button></p></div></section>`);
  $('#bk').onclick = () => home();
  $('#rs').onclick = () => { if (confirm('Reset your Career Record and trophies? This cannot be undone.')) { store.reset(); careerView(); } };
}

// ---- Trophy Cabinet
function trophyView() {
  label('Trophy Cabinet');
  const c = store.get(); const s = statsFor(c, showNumber());
  view(`<section class="rise"><div class="slab"><h2 class="poster mid">Trophy Cabinet</h2><p class="dim small">${TROPHIES.filter((a) => c.trophies[a.key]).length} of ${TROPHIES.length} unlocked.</p>
  <ul class="trophies">${TROPHIES.map((a) => { const at = c.trophies[a.key]; const p = a.progress?.(s);
    return `<li class="trophy${at ? '' : ' locked'}">${badgeSvg(a.art, 64)}<b>${esc(a.name)}</b><p>${esc(a.description)}</p>${at ? `<span class="px gold">Won ${new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>` : p ? `<div class="prog" role="img" aria-label="${p[0]} of ${p[1]}"><i style="width:${(p[0] / p[1]) * 100}%"></i></div><span class="px">${p[0]} / ${p[1]}</span>` : `<span class="px">Locked</span>`}</li>`; }).join('')}</ul>
  <p class="btns"><button class="btn ghost" id="bk">Back</button></p></div></section>`);
  $('#bk').onclick = () => home();
}

/** Fallback when the share sheet is unavailable (e.g. inside an embedded frame): show the card to save by hand. */
function showImage(src: string) {
  const d = document.createElement('div'); d.className = 'modal'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Result image');
  d.innerHTML = `<div class="slab center"><img src="${src}" alt="JOBBER result card"><p class="dim small">Press and hold (or right-click) the image to save it.</p><button class="btn cream" id="mx">Close</button></div>`;
  document.body.append(d); const close = () => d.remove();
  (d.querySelector('#mx') as HTMLElement).onclick = close; d.onclick = (e) => { if (e.target === d) close(); };
  (d.querySelector('#mx') as HTMLElement).focus();
}

$('#qcount').textContent = String(DEMO.pool.length);
const soundBtn = $('#snd') as HTMLButtonElement;
const paintSound = () => { const on = soundOn(); soundBtn.innerHTML = iconSvg(UI_ICONS[on ? 'soundOn' : 'soundOff'], 'currentColor', 18) + `<span>Sound ${on ? 'on' : 'off'}</span>`; soundBtn.setAttribute('aria-pressed', String(on)); };
soundBtn.onclick = () => { setSound(!soundOn()); paintSound(); }; paintSound();
home();
void store.connect(() => { if (!show) home(); });
