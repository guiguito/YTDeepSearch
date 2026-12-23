import type { Page } from '@playwright/test';
import { expect, searched, state, test } from './fake';

const send = (page: Page, link: string) => page.evaluate((l) => {
  const w = window as unknown as { fake: { link: string }; emit: (e: string, p: unknown) => void };
  w.fake.link = l;
  w.emit('open-link', null);
}, link);

test('a video sent from the browser opens as a project, and the second time where it is', async ({ page, launch }) => {
  await launch({ link: 'https://www.youtube.com/watch?v=vid00000042' });
  // It is what started the app.
  await expect(page.getByRole('heading', { name: '1 selected video' })).toBeVisible();
  await expect.poll(async () => (await state(page)).projects.length).toBe(1);
  await expect(page.getByText('Opening it from YouTube')).toHaveCount(0);
  await page.getByRole('link', { name: 'Documents' }).click();
  await send(page, 'https://www.youtube.com/watch?v=vid00000042');
  await expect(page.getByRole('heading', { name: '1 selected video' })).toBeVisible();
  expect((await state(page)).projects).toHaveLength(1);
});

test('a playlist opens too, and a page without a video says what to do', async ({ page, launch }) => {
  await launch();
  await send(page, '');
  await expect(page.getByText('Open a video, playlist or channel on YouTube first')).toBeVisible();
  await send(page, 'https://www.youtube.com/playlist?list=PL1');
  await expect(page.getByRole('heading', { name: 'Bread school' })).toBeVisible();
  await send(page, 'https://www.youtube.com/playlist?list=empty');
  await expect(page.getByText('This list is private or empty.')).toBeVisible();
});

test('the bookmark is offered once there is a project, and only until answered', async ({ page, launch }) => {
  await launch();
  const tip = page.getByText('Already on YouTube?');
  await expect(page.getByRole('heading', { name: 'What do you want to learn?' })).toBeVisible();
  await expect(tip).toHaveCount(0);
  await searched(page);
  await page.getByRole('link', { name: 'Home' }).click();
  await page.getByRole('button', { name: 'Set it up' }).click();
  await expect(tip).toHaveCount(0);
  await expect.poll(async () => (await state(page)).opened).toEqual(['bookmark']);
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Add it to my browser' }).click();
  await expect.poll(async () => (await state(page)).opened).toEqual(['bookmark', 'bookmark']);
});
