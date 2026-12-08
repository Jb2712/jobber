import { expect, test } from '@playwright/test';

test("plays today's show from start to results", async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText(/#\d{3}/).first()).toBeVisible();
  await expect(page.getByText(/Next show in \d\d:\d\d:\d\d/)).toBeVisible();
  await page.goto('/play');
  await page.getByRole('button', { name: 'Ring the bell' }).click();
  for (let i = 0; i < 7; i++) {
    await expect(page.locator('#q-text')).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByRole('button', { name: i === 6 ? 'See the results' : 'Next match' }).click();
  }
  await expect(page.locator('#res-h')).toBeVisible({ timeout: 15_000 });
});

test('serves security headers and the Tape Library', async ({ request, page }) => {
  const res = await request.get('/');
  expect(res.headers()['x-frame-options']).toBe('DENY');
  expect(res.headers()['x-content-type-options']).toBe('nosniff');
  await page.goto('/tape-library');
  await expect(page.locator('h1')).toBeVisible();
});
