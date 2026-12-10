import { devices, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

/**
 * "Beat my score" end to end, with separate browsers for each player (separate cookies = separate players).
 * Run against a fresh database: PGLITE_DIR=… npm run db:setup && npm run build && npm start.
 * Serial: later players use the links earlier ones shared.
 */
test.describe.configure({ mode: 'serial' });
// It creates nine players and their challenge events, so it never runs against a live site's real stats.
test.skip(!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(process.env.E2E_BASE_URL || 'http://localhost:3000'), 'local server only');

const SHARE_TEXT = /^I scored (\d+)\/700 at (?:the )?[A-Z][\w ]+ on JOBBER #(\d{3})\. Think you can beat me\? (https?:\/\/\S+\/c\/([0-9A-Z]{8}))$/;

/** A phone whose share sheet is stubbed: records what was shared, or behaves as if the sheet was closed. */
async function phone(browser: Browser, sheet: 'share' | 'dismiss' = 'share'): Promise<BrowserContext> {
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript((mode) => {
    const w = window as unknown as { __shared: unknown[] };
    w.__shared = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: unknown) => {
        if (mode === 'dismiss') throw new DOMException('Share canceled', 'AbortError');
        w.__shared.push(data);
      },
    });
  }, sheet);
  return ctx;
}

async function desktop(browser: Browser, clipboard = true): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  if (clipboard) await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  return ctx;
}

/** Plays the 7 matches: `picks[i]` is an answer to type for match i, otherwise it is skipped. */
async function playShow(page: Page, picks: Record<number, string> = {}) {
  for (let i = 0; i < 7; i++) {
    await expect(page.locator('#q-text')).toBeVisible({ timeout: 15_000 });
    if (picks[i]) {
      await page.locator('#answer').fill(picks[i]);
      await page.getByRole('button', { name: 'Lock in' }).click();
    } else await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('button', { name: i === 6 ? 'See the results' : 'Next match' }).click();
  }
  await expect(page.locator('#res-h')).toBeVisible({ timeout: 15_000 });
}

async function sharedText(page: Page): Promise<string> {
  const shared = await page.evaluate(() => (window as unknown as { __shared: { text: string }[] }).__shared);
  expect(shared).toHaveLength(1);
  return shared[0].text;
}

let linkA = '';
let codeA = '';
let answer = { name: '', points: 0 };

test('A finishes the daily show and copies a challenge link on desktop', async ({ browser }) => {
  const ctx = await desktop(browser);
  const page = await ctx.newPage();
  await page.goto('/play?utm_source=e2e&utm_campaign=launch');
  await page.getByRole('button', { name: 'Ring the bell' }).click();
  await playShow(page);

  // Primary action visible without scrolling; the old under-50 comparison note is gone.
  const challenge = page.getByRole('button', { name: 'Challenge a mate' });
  await expect(challenge).toBeInViewport();
  await expect(page.getByText(/Comparisons appear once/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Copy result' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Image' })).toBeVisible();

  await expect(page.getByText('Link copied')).toHaveCount(0);
  await challenge.click();
  await expect(page.getByText(/Link copied/)).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const m = text.match(SHARE_TEXT);
  expect(m, text).not.toBeNull();
  expect(text.startsWith('I scored 0/700 at the Warehouse Gym on JOBBER #')).toBe(true);
  linkA = m![3];
  codeA = m![4];

  // Note one correct answer from match 1 so B can outscore A.
  const card = page.locator('h3:has-text("The card") + ol > li').first();
  await card.getByRole('button').first().click();
  const top = card.locator('ul > li').first();
  answer = { name: (await top.locator('span').first().innerText()).trim(), points: Number((await top.innerText()).match(/\+(\d+)/)![1]) };
  expect(answer.points).toBeGreaterThan(0);
  await ctx.close();
});

test('the link preview shows the score and show, never answers', async ({ request }) => {
  const res = await request.get(linkA);
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain('<meta property="og:title" content="Can you beat 0/700? · JOBBER #');
  expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
  expect(html).not.toContain(answer.name);
  const img = html.match(/<meta property="og:image" content="([^"]+)"/)![1];
  const png = await request.get(img.replace(/^https?:\/\/[^/]+/, ''));
  expect(png.status()).toBe(200);
  expect(png.headers()['content-type']).toBe('image/png');
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toMatch(/User-Agent: WhatsApp[\s\S]*Allow: \/c\//);
});

test('B opens it on a phone, plays the same card, wins by the right margin and challenges someone else', async ({ browser }) => {
  const ctx = await phone(browser);
  const page = await ctx.newPage();
  await page.goto(linkA);
  // Above the fold: the score to beat, venue, show, one button, one line. The clock has not started.
  await expect(page.getByText(/You.ve been challenged/)).toBeInViewport();
  await expect(page.locator('#ch-h')).toContainText('0 / 700');
  await expect(page.locator('#ch-h')).toContainText('The Warehouse Gym');
  await expect(page.getByText('Same 7 wrestling questions, 25 seconds each. Rarer answers score more.')).toBeVisible();
  const bell = page.getByRole('button', { name: 'Ring the bell' });
  await expect(bell).toHaveCount(1);
  await expect(bell).toBeInViewport();
  await expect(page.locator('#q-text')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/challenge-landing-phone.png' });

  await bell.click();
  await playShow(page, { 0: answer.name });
  const h2h = page.getByTestId('head-to-head');
  await expect(h2h).toContainText(`You won by ${answer.points} point`);
  const again = page.getByRole('button', { name: 'Challenge someone else' });
  await expect(again).toBeInViewport();
  await page.screenshot({ path: 'test-results/challenge-result-phone.png' });

  await again.click();
  const text = await sharedText(page);
  const m = text.match(SHARE_TEXT);
  expect(m, text).not.toBeNull();
  expect(Number(m![1])).toBe(answer.points);
  expect(m![4]).not.toBe(codeA); // B shares B's own result
  await expect(page.getByText(/Link copied/)).toHaveCount(0); // the sheet, not a copy

  // Refresh: the comparison comes straight back, and no second completion is recorded (checked in the stats run).
  await page.reload();
  await expect(page.getByTestId('head-to-head')).toContainText(`You won by ${answer.points} point`);
  await expect(page.getByRole('button', { name: 'Ring the bell' })).toHaveCount(0);
  await ctx.close();
});

test('C skips everything and gets a time-limit draw; a closed share sheet says nothing', async ({ browser }) => {
  const ctx = await phone(browser, 'dismiss');
  const page = await ctx.newPage();
  await page.goto(linkA);
  await page.getByRole('button', { name: 'Ring the bell' }).click();
  await playShow(page);
  await expect(page.getByTestId('head-to-head')).toContainText('Time-limit draw');
  await page.getByRole('button', { name: 'Challenge someone else' }).click();
  await page.waitForTimeout(300);
  await expect(page.getByText(/Link copied/)).toHaveCount(0);
  await expect(page.getByText(/Copying is blocked/)).toHaveCount(0);
  await ctx.close();
});

test('D already played today, so the link shows the comparison immediately', async ({ browser }) => {
  const ctx = await phone(browser);
  const page = await ctx.newPage();
  await page.goto('/play');
  await page.getByRole('button', { name: 'Ring the bell' }).click();
  await playShow(page, { 0: answer.name });
  await page.goto(linkA);
  await expect(page.getByTestId('head-to-head')).toContainText(`You won by ${answer.points} point`);
  await expect(page.getByRole('button', { name: 'Ring the bell' })).toHaveCount(0);
  await ctx.close();
});

test("a player opening their own link sees their result and a note, not a rematch", async ({ browser }) => {
  const ctx = await desktop(browser);
  const page = await ctx.newPage();
  await page.goto('/play');
  await page.getByRole('button', { name: 'Ring the bell' }).click();
  await playShow(page);
  await page.getByRole('button', { name: 'Challenge a mate' }).click();
  const own = (await page.evaluate(() => navigator.clipboard.readText())).match(SHARE_TEXT)![3];
  await page.goto(own);
  await expect(page.getByText('This is your own challenge link')).toBeVisible();
  await expect(page.getByTestId('head-to-head')).toHaveCount(0);
  await ctx.close();
});

test('an older show: E challenges from the Tape Library, F plays it after the fact and keeps today intact', async ({ browser }) => {
  const e = await desktop(browser, false); // no clipboard permission: exercises the fallback copy
  const pe = await e.newPage();
  await pe.goto('/tape-library/0');
  await pe.getByRole('button', { name: 'Ring the bell' }).click();
  await playShow(pe);
  await pe.getByRole('button', { name: 'Challenge a mate' }).click();
  await expect(pe.getByText(/Link copied/)).toBeVisible();
  await e.grantPermissions(['clipboard-read']);
  const m = (await pe.evaluate(() => navigator.clipboard.readText())).match(SHARE_TEXT);
  expect(m).not.toBeNull();
  expect(m![2]).toBe('000');
  await e.close();

  const f = await phone(browser);
  const pf = await f.newPage();
  await pf.goto(m![3]);
  await expect(pf.getByText(/It.s a replay, so today.s show and your streak aren.t touched/)).toBeVisible();
  await pf.getByRole('button', { name: 'Ring the bell' }).click();
  await playShow(pf);
  await expect(pf.getByTestId('head-to-head')).toContainText('Time-limit draw');
  await pf.goto('/play');
  await expect(pf.getByText('Everyone starts as a jobber')).toBeVisible(); // today's show still unplayed
  await f.close();
});

test('broken and unknown links get a friendly page', async ({ page }) => {
  for (const path of ['/c/ZZZZZZZZ', '/c/not-a-code']) {
    const res = await page.goto(path);
    expect(res?.status()).toBe(404);
    await expect(page.getByText('No-show')).toBeVisible();
    await expect(page.getByRole('link', { name: /Play today.s show/ })).toBeVisible();
  }
});
