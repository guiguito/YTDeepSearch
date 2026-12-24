import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, searched, state, test } from './fake';

const picture = readFileSync(`${import.meta.dirname}/../picture.mp4`).toString('base64');
const go = (page: Page) => page.getByRole('dialog').getByRole('button', { name: 'Read what’s on screen' });

test('what is on screen is read once told to, for a price said first, and can be taken out', async ({ page, launch }) => {
  // How bright each large picture is, as it is handed to AI.
  await page.addInitScript(() => {
    const w = window as unknown as { light: number[] };
    w.light = [];
    const original = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      if (this.height === 720) {
        const { data } = this.getContext('2d')!.getImageData(0, 0, this.width, this.height);
        w.light.push(data.reduce((n, x, i) => (i % 4 ? n : n + x), 0) / (data.length / 4));
      }
      return original.apply(this, args);
    };
  });
  await launch({ picture });
  await searched(page);
  await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
  await go(page).click();
  await expect(page.getByText(/Costs \$0\.0\d+ at most, and usually less\. Done once/)).toBeVisible();
  expect((await state(page)).fetched).toEqual([]);
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByText('2 notes on what’s on screen')).toBeVisible({ timeout: 25_000 });
  await page.getByRole('tab', { name: 'Transcript' }).or(page.getByRole('heading', { name: 'Transcript' })).click();
  // As it was typed, line breaks included.
  expect(await page.getByRole('dialog').locator('li', { hasText: 'def feed' }).innerText()).toContain('def feed():\n    return 1');
  const s = await state(page);
  expect(s.fetched).toEqual(['small', 'large']);
  // The white slide, then the dark one: each from its own second, not whatever was there before.
  const [white, dark] = await page.evaluate(() => (window as unknown as { light: number[] }).light);
  expect(white).toBeGreaterThan(200);
  expect(dark).toBeLessThan(80);
  // One contact sheet, then the two pictures picked from it.
  expect(s.requests.filter((r: { feature: string }) => r.feature === 'reading the screen').map((r: { pictures: number }) => r.pictures)).toEqual([1, 2]);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByText('What’s on screen was read too')).toHaveCount(1);
  // An answer is written with it.
  await page.getByRole('button', { name: 'Ask about these videos' }).click();
  await page.getByRole('textbox', { name: 'Your question' }).fill('How much flour?');
  await page.keyboard.press('Enter');
  await expect.poll(async () => JSON.stringify((await state(page)).requests.at(-1)?.messages ?? '') + JSON.stringify((await state(page)).requests.at(-2)?.messages ?? '')).toContain('[On screen: Flour: 200 g]');
  await page.getByRole('tab', { name: 'Sources' }).click();
  await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(go(page)).toBeVisible();
});

test('a video with nothing to read is only looked at once', async ({ page, launch }) => {
  await launch({ picture, nothingShown: true });
  await searched(page);
  await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
  await go(page).click();
  await page.getByRole('button', { name: 'Read it' }).click();
  await expect(page.getByRole('dialog').getByText('Nothing on screen adds to what is said.')).toBeVisible({ timeout: 25_000 });
  // The large picture is not even fetched.
  expect((await state(page)).fetched).toEqual(['small']);
  await expect(go(page)).toHaveCount(0);
});

test('a silent video is offered, read more closely, and can then be asked about', async ({ page, launch }) => {
  await launch({ picture, noCaptions: true, pace: 20 });
  await page.getByRole('combobox').fill('https://www.youtube.com/watch?v=vid00000042');
  await page.keyboard.press('Enter');
  const ask = page.getByRole('button', { name: 'Read what’s on screen' });
  await ask.click();
  await page.getByRole('button', { name: 'Read it' }).click();
  await page.getByRole('button', { name: 'Stop' }).click();
  await ask.click();
  await page.getByRole('button', { name: 'Read it' }).click();
  await page.getByRole('button', { name: 'Watch with transcript' }).click({ timeout: 25_000 });
  await expect(page.getByText('No captions, only what the picture shows')).toBeVisible();
  await expect(page.getByText('Flour: 200 g')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Transcribe on this computer' })).toBeVisible();
  expect((await state(page)).fetched.at(-1)).toBe('medium');
});

test('all videos of a project are read after one yes', async ({ page, launch }) => {
  await launch({ picture });
  await searched(page);
  await page.getByRole('button', { name: 'Read what’s on screen in 3 videos' }).click();
  await expect(page.getByText(/looks through 3 videos, one after the other/)).toBeVisible();
  await page.getByRole('button', { name: 'Read them' }).click();
  await expect(page.getByText('What’s on screen was read too')).toHaveCount(3, { timeout: 25_000 });
  await expect(page.getByRole('button', { name: /in 3 videos/ })).toHaveCount(0);
});

test('a plan is named instead of a price, and tools that cannot see say so', async ({ page, launch }) => {
  await launch({ picture, settings: { provider: 'claude' }, clis: { claude: { found: true, signedIn: true }, vibe: { found: true, signedIn: null } } });
  await searched(page);
  await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
  await go(page).click();
  await expect(page.getByText('Counts in your Claude plan.')).toBeVisible();
  await page.evaluate(() => { const w = window as unknown as { fake: { settings: { provider: string } } }; w.fake.settings.provider = 'vibe'; sessionStorage.setItem('fake', JSON.stringify(w.fake)); });
  await page.reload();
  await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
  await expect(page.getByText('Vibe can’t be given pictures.')).toBeVisible();
  await expect(go(page)).toBeDisabled();
});
