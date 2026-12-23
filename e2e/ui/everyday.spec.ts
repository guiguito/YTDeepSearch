import type { Page } from '@playwright/test';
import { expect, searched, state, test } from './fake';

const details = {
  channelName: 'Bread School', subscriberCount: 1_720_000, likeCount: 33_000, viewCount: 1_200_000, publishedAt: Date.UTC(2024, 5, 15, 12),
  chapters: [{ start: 0, title: 'Flour and water' }, { start: 122, title: 'The daily feeding' }, { start: 600, title: 'Baking' }],
  replayed: Array.from({ length: 100 }, (_, i) => (i === 0 ? 1 : i === 40 ? 0.9 : 0.2)),
};
const player = (page: Page) => page.frameLocator('iframe[title^="Video:"]');
const move = (page: Page, at: number) => page.frames().find((f) => f.url().includes('/player'))!.evaluate(`player.at = ${at}`);
const palette = (page: Page) => page.getByRole('combobox', { name: 'Find anything' });

test.describe('the video window', () => {
  test('shows chapters, the most replayed second and where the video comes from', async ({ page, launch }) => {
    await launch({ details });
    await searched(page);
    await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('1.7M subscribers')).toBeVisible();
    await expect(dialog.getByText(/^1\.2M views\s*33K likes\s*Jun 15, 2024$/)).toBeVisible();
    await expect(dialog.getByRole('tab', { name: 'Chapters', selected: true })).toBeVisible();
    await dialog.getByRole('button', { name: /The daily feeding/ }).click();
    await expect(player(page).getByText(/at 122$/)).toBeVisible();
    await expect(dialog.locator('[aria-current=true]')).toContainText('The daily feeding');
    await dialog.getByRole('button', { name: 'Most replayed 8:00' }).click();
    await expect(player(page).getByText(/at 480$/)).toBeVisible();
    await dialog.getByRole('tab', { name: 'Transcript' }).click();
    await expect(dialog.getByRole('heading', { name: 'The daily feeding' })).toBeAttached();
    // Found lines come from all over, so headings would mislead.
    await dialog.getByLabel('Search in this transcript').fill('feed the starter');
    await expect(dialog.getByRole('heading', { name: 'The daily feeding' })).toHaveCount(0);
  });

  test('is what it was when YouTube has nothing to add', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Transcript' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /line 3$/ }).first()).toBeVisible();
    await expect(dialog.getByRole('tab')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Most replayed/ })).toHaveCount(0);
  });

  test('goes on where the video was left, except to look up a citation', async ({ page, launch }) => {
    await launch({ details });
    await searched(page);
    const watch = page.getByRole('button', { name: 'Watch with transcript' }).first();
    await watch.click();
    await expect(player(page).getByText(/at 0$/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start over' })).toHaveCount(0);
    await move(page, 600);
    await expect(page.getByRole('dialog').locator('[aria-current=true]')).toContainText('Baking');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: /^Play .*, watched up to 10:01$/ }).first()).toBeVisible();

    await page.reload();
    await watch.click();
    await expect(player(page).getByText(/at 601$/)).toBeVisible();
    await page.getByRole('button', { name: 'Start over' }).click();
    await expect(player(page).getByText(/at 0$/)).toBeVisible();
    await move(page, 700);
    await expect.poll(async () => Object.values((await state(page)).watched as Record<string, { at: number }>)[0].at, { timeout: 9000 }).toBe(701);
    await page.keyboard.press('Escape');

    await page.getByRole('tab', { name: 'Chat' }).click();
    await page.getByRole('button', { name: 'How do I keep a starter alive?' }).click();
    await page.getByRole('button', { name: /^Source 1 at 2:05/ }).click();
    await expect(player(page).getByText(/at 125$/)).toBeVisible();
    await expect(page.getByRole('dialog').locator('[aria-current=true]')).toBeVisible();
    await page.keyboard.press('Escape');
    expect(Object.values((await state(page)).watched)).toEqual([{ at: 701, length: 1200 }]);
  });
});

test.describe('choosing videos', () => {
  test('results can be narrowed and sorted, and say what is already in the library', async ({ page, launch }) => {
    await launch();
    await searched(page);
    const add = page.getByRole('button', { name: /^Add sourdough/ });
    const before = await add.count();
    await page.getByRole('combobox', { name: 'Length' }).selectOption('Over 20 minutes');
    await expect(page.getByText(/^sourdough starter in depth/)).toBeVisible();
    await expect(add).toHaveCount(2);
    await page.getByRole('combobox', { name: 'Order' }).selectOption('Most viewed first');
    await expect.poll(async () => (await state(page)).searched.at(-1)).toMatchObject({ length: 'long', date: '', sort: 'views', offset: 0 });
    // A new search keeps the filters.
    await page.getByRole('combobox', { name: 'Search for more videos' }).fill('rye');
    await page.keyboard.press('Enter');
    await expect(page.getByText(/^rye in depth/)).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByRole('button', { name: /^Add rye/ })).toHaveCount(12);
    await expect(add).toHaveCount(before);

    await page.getByRole('button', { name: /^Remove sourdough/ }).first().click();
    await expect(page.getByText('Already in your library')).toHaveCount(1);
  });

  test('a channel is narrowed without asking YouTube again', async ({ page, launch }) => {
    await launch();
    await page.getByRole('combobox').fill('@breadschool');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: /^Add lesson/ })).toHaveCount(60);
    await page.getByRole('combobox', { name: 'Date' }).selectOption('This week');
    await expect(page.getByRole('button', { name: /^Add lesson/ })).toHaveCount(7);
    await page.getByRole('combobox', { name: 'Order' }).selectOption('Most viewed first');
    await expect(page.getByRole('button', { name: /^Add lesson/ }).first()).toHaveAccessibleName('Add lesson part 7');
    await page.getByRole('combobox', { name: 'Length' }).selectOption('Under 4 minutes');
    await expect(page.getByText('No video matches these filters.')).toBeVisible();
    expect((await state(page)).searched).toEqual([]);
  });
});

test.describe('find anything', () => {
  test('opens projects, videos and the second something was said', async ({ page, launch }) => {
    await launch({ details });
    await searched(page);
    await page.getByRole('link', { name: /^Usage/ }).click();
    await page.keyboard.press('ControlOrMeta+k');
    await expect(palette(page)).toBeFocused();
    await expect(page.getByRole('option', { name: 'sourdough 3 videos' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('option', { name: 'Search a new topic' })).toBeVisible();
    await palette(page).fill('feed');
    await page.getByRole('option', { name: /please feed the starter/ }).first().click();
    await expect(player(page).getByText(/at 125$/)).toBeVisible();
    // Never two windows at once.
    await page.keyboard.press('ControlOrMeta+k');
    await expect(palette(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Find' }).click();
    await palette(page).fill('sourdough');
    await expect(page.getByRole('group', { name: 'Videos' }).getByRole('option')).toHaveCount(3);
    await expect(page.getByRole('group', { name: 'Projects' }).getByRole('option')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: '3 selected videos' })).toBeVisible();
  });

  test('does things, and closes with its own shortcut', async ({ page, launch }) => {
    await launch();
    await page.keyboard.press('ControlOrMeta+k');
    await palette(page).fill('theme');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByRole('option').last()).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ControlOrMeta+k');
    await expect(palette(page)).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+k');
    await palette(page).fill('sett');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await page.keyboard.press('ControlOrMeta+k');
    await palette(page).fill('rye bread');
    await page.getByRole('option', { name: 'Search YouTube for “rye bread”' }).click();
    await expect(page.getByRole('heading', { name: '3 selected videos' })).toBeVisible();
  });
});

test('finished work is announced to someone in another app, and a click opens it', async ({ page, launch }) => {
  await launch({ away: true, pace: 250, slow: 'library question' });
  await searched(page);
  await page.getByRole('link', { name: 'Ask' }).click();
  await page.getByRole('textbox', { name: 'Question or words' }).fill('how to feed it?');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
  await page.getByRole('link', { name: /^Usage/ }).click();
  await expect(page.getByText('Feed it every day')).toBeVisible();
  await expect(page).toHaveURL(/\/ask\/?\?doc=/);
  expect((await state(page)).notified).toEqual([{ title: 'Your answer is ready', body: 'how to feed it?' }]);
});
