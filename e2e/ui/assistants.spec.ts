import type { Page } from '@playwright/test';
import { expect, searched, state, test } from './fake';

/** What an assistant does behind the app's back. */
const outside = (page: Page, change: string) => page.evaluate((change) => {
  const db = (window as unknown as { fake: unknown }).fake;
  new Function('db', `${change}; db.outside++;`)(db);
}, change);

test('assistants are off until allowed, and are told how to connect', async ({ page, launch }) => {
  await launch({}, '/settings');
  await expect(page.getByRole('list', { name: 'Assistants on this computer' })).toHaveCount(0);
  await page.getByRole('checkbox', { name: /Let AI assistants read your library/ }).click();
  await expect.poll(async () => (await state(page)).settings).toMatchObject({ assistants: true });
  expect((await state(page)).settings.assistantsAdd).toBeUndefined();
  await page.getByText('Set up by hand, or in another assistant').click();
  await page.getByRole('button', { name: 'Copy for Claude Code' }).click();
  await page.getByRole('button', { name: 'Copy for Claude Desktop and others' }).click();
  await expect.poll(async () => (await state(page)).copied.length).toBe(2);
  const [code, desktop] = (await state(page)).copied;
  expect(code.text).toBe("claude mcp add --transport stdio --scope user yt-deepsearch -- '/Applications/YT DeepSearch.app/Contents/MacOS/yt-deepsearch' mcp");
  expect(JSON.parse(desktop.text)).toEqual({ mcpServers: { 'yt-deepsearch': { command: '/Applications/YT DeepSearch.app/Contents/MacOS/yt-deepsearch', args: ['mcp'] } } });

  await page.getByRole('checkbox', { name: /Also let them find and add videos/ }).click();
  await expect.poll(async () => (await state(page)).settings.assistantsAdd).toBe(true);
  // What they do shows up while the page is open.
  await outside(page, "db.activity = [{ at: Date.now(), client: 'Claude', tool: 'search_library', detail: 'starter' }]");
  await expect(page.getByRole('list', { name: 'What assistants did last' })).toHaveText(/Claude searched your library for “starter”just now/);
});

test('Claude is connected with one click, and shown as connected once it gets through', async ({ page, launch }) => {
  await launch({ desktop: false, settings: { assistants: true } }, '/settings');
  const list = page.getByRole('list', { name: 'Assistants on this computer' });
  await expect(list).toContainText('Not found on this computer');
  await expect(page.getByRole('button', { name: 'Connect Claude Desktop' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Connect Claude Code' }).click();
  await expect(list).toContainText('It works in Claude Code sessions you start from now on');
  await page.waitForTimeout(2500);
  await outside(page, 'db.connections[0].seen = Date.now()');
  await expect(list).toContainText('Connected, last seen just now');
  await page.getByRole('button', { name: 'Disconnect Claude Code' }).click();
  await expect(page.getByRole('button', { name: 'Connect Claude Code' })).toBeVisible();
});

test('a connection that fails says why', async ({ page, launch }) => {
  await launch({ settings: { assistants: true }, fail: { assistant_connect: { code: 'claude', message: 'Claude Code said: Not today' } } }, '/settings');
  await page.getByRole('button', { name: 'Connect Claude Code' }).click();
  await expect(page.getByText('Claude Code said: Not today')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect Claude Code' })).toBeEnabled();
});

test('a copy that will not stay is pointed out', async ({ page, launch }) => {
  await launch({ temporary: true, settings: { assistants: true } }, '/settings');
  await expect(page.getByText(/Move the app to your Applications folder/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect Claude Code' })).toBeDisabled();
});

test('what an assistant adds appears in the open project', async ({ page, launch }) => {
  await launch({ settings: { assistants: true, assistantsAdd: true } });
  await searched(page);
  await expect.poll(async () => (await state(page)).projects.length).toBe(1);
  // Long enough to know what the library was like before.
  await page.waitForTimeout(2500);
  await outside(page, `const p = db.projects[0];
    p.videos = [...p.videos, { ...p.videos[0], id: 'vid99999999', title: 'Added by Claude' }];
    db.contents.unshift({ id: 'x', projectId: p.id, typeId: 'assistant', title: 'Notes from Claude', topic: '', content: 'Feed it.', sources: [], version: 1, coverId: null, createdAt: 1, updatedAt: 1, images: [], versions: [] })`);
  await expect(page.getByRole('heading', { name: '4 selected videos' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Selected videos' }).getByText('Added by Claude')).toBeVisible();
  await page.getByRole('tab', { name: 'Documents 1' }).click();
  await expect(page.getByRole('button', { name: /^Notes from Claude Written by an assistant/ })).toBeVisible();
});
