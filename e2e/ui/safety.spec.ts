import { expect, searched, state, test } from './fake';

test('a deleted document comes back with one click, or later from Settings', async ({ page, launch }) => {
  await launch();
  await searched(page);
  await page.getByRole('tab', { name: 'Documents' }).click();
  await page.getByRole('button', { name: 'Write report' }).click();
  await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible();
  await page.getByRole('link', { name: 'Documents' }).click();
  const card = page.getByRole('button', { name: /^Sourdough Report/ });
  const remove = async () => {
    await card.click();
    await page.getByRole('button', { name: 'Delete document' }).click();
    await expect(page.getByText('Nothing written yet')).toBeVisible();
  };
  await remove();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(card).toBeVisible();
  expect((await state(page)).trash).toEqual([]);

  await remove();
  await page.getByRole('link', { name: 'Settings' }).click();
  const list = page.getByRole('list', { name: 'Recently deleted' });
  await expect(list).toContainText('Document Sourdough');
  await page.getByRole('button', { name: 'Bring back Sourdough' }).click();
  await expect(list).toHaveCount(0);
  await page.getByRole('link', { name: 'Documents' }).click();
  await expect(card).toBeVisible();

  await remove();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByText('Deleted for good')).toBeVisible();
  await expect(list).toHaveCount(0);
  expect((await state(page)).trash).toEqual([]);
});

test('a project, a chat and an illustration can be undone too', async ({ page, launch }) => {
  await launch();
  await searched(page);
  await page.getByRole('tab', { name: 'Chat' }).click();
  await page.getByRole('button', { name: /starter alive/ }).click();
  const answer = page.getByText('This one is invented');
  await expect(page.getByRole('button', { name: 'Copy answer' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear chat' }).click();
  await expect(answer).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(answer).toBeVisible();

  await page.getByRole('tab', { name: 'Documents' }).click();
  await page.getByRole('button', { name: 'Write report' }).click();
  await page.getByRole('button', { name: 'New illustration' }).click();
  await page.getByLabel('What the image should show').fill('Bread');
  await page.getByRole('button', { name: 'Create illustration' }).click();
  await expect(page.getByText('Cover', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Delete image' }).click();
  await expect(page.getByText('None yet. The first one becomes the cover.')).toBeVisible();
  await page.getByRole('listitem').filter({ hasText: 'Illustration deleted' }).getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('img', { name: 'Bread' })).toBeVisible();

  await page.getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Options for sourdough' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByText('No projects yet')).toBeVisible();
  await page.getByRole('listitem').filter({ hasText: 'Project deleted' }).getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('link', { name: 'sourdough' })).toBeVisible();
});

test('a failed deletion says so and keeps everything', async ({ page, launch }) => {
  await launch({ fail: { content_delete: { code: 'database', message: 'The disk is full.' } } });
  await searched(page);
  await page.getByRole('tab', { name: 'Documents' }).click();
  await page.getByRole('button', { name: 'Write report' }).click();
  await page.getByRole('button', { name: 'Delete document' }).click();
  await expect(page.getByText('The disk is full.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible();
});

test('automatic backups are listed and one can be restored', async ({ page, launch }) => {
  const at = new Date(2026, 11, 20, 9, 30).getTime();
  await launch({ backups: [{ name: '2026-12-20 09.30.00 daily.zip', at, size: 3_400_000 }, { name: '2026-12-19 08.00.00 before restoring.zip', at: at - 864e5, size: 12_300_000 }] }, '/settings');
  const list = page.getByRole('list', { name: 'Automatic backups' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  await expect(list).toContainText('3.4 MB');
  await expect(list).toContainText('before a restore');
  await list.getByRole('button', { name: /^Restore the backup of/ }).first().click();
  await expect(page.getByText('What you have now is kept first')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(page.getByText('Backup restored')).toBeVisible();
  expect((await state(page)).restored).toEqual(['2026-12-20 09.30.00 daily.zip']);
});

test('waiting for a newer YouTube reader is explained', async ({ page, launch }) => {
  await launch();
  const tell = (waiting: boolean) => page.evaluate((w) => (window as unknown as { emit: (e: string, p: unknown) => number }).emit('reader-update', w), waiting);
  await expect.poll(() => tell(true)).toBeGreaterThan(0);
  const toast = page.getByText('Getting the latest YouTube reader, then trying again');
  await expect(toast).toBeVisible();
  await tell(false);
  await expect(toast).toHaveCount(0);
});
