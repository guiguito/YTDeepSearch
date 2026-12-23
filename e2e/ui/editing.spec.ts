import type { Page } from '@playwright/test';
import { expect, searched, state, test, type Options } from './fake';

const TEXT = '# Sourdough\n\nFeed the starter every day [1 @ 2:05].\n\n- Use a jar\n- Keep it warm [2 @ 10:00]\n\n| Step | Time |\n| --- | --- |\n| Feed | 1 day |\n\nBake it hot.';
const body = (page: Page) => page.locator('.doc').first();

/** Drags over the words, as someone reading would. */
async function select(page: Page, words: string) {
  const at = await body(page).getByText(words).first().evaluate((el, words) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const i = n.textContent!.indexOf(words);
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + words.length);
      const b = r.getBoundingClientRect();
      return { x: b.x, y: b.y + b.height / 2, end: b.right };
    }
    throw new Error('not found');
  }, words);
  await page.mouse.move(at.x + 1, at.y);
  await page.mouse.down();
  await page.mouse.move(at.end - 1, at.y, { steps: 4 });
  await page.mouse.up();
}
async function open(page: Page, launch: (o?: Options) => Promise<void>, o?: Options) {
  await launch(o);
  await searched(page);
  await page.getByRole('button', { name: 'Write a document' }).click();
  await page.getByText('Blog post', { exact: true }).click();
  await page.getByRole('button', { name: 'Write blog post' }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Document text, in Markdown').fill(TEXT);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('button', { name: 'Version 2' })).toBeVisible();
}
const text = async (page: Page) => (await state(page)).contents.find((c: { typeId: string }) => c.typeId === 'blog-post').content;

test('one passage is changed, the rest stays word for word, and it can be undone', async ({ page, launch }) => {
  await open(page, launch);
  const box = page.getByRole('form', { name: 'Change this passage' });
  await expect(box).toHaveCount(0);
  await select(page, 'starter every');
  await expect(box).toBeVisible();
  await expect(page.locator('[data-picked]')).toHaveText(/^Feed the starter every day/);
  await box.getByRole('button', { name: 'Shorter' }).click();

  const changed = page.getByRole('region', { name: 'What changed' });
  await expect(changed.getByText('1 passage changed since version 2')).toBeVisible();
  await expect(changed.locator('del')).toHaveText('every');
  // The title is above already.
  await expect(changed.locator('h1')).toHaveCSS('position', 'absolute');
  await expect(changed.locator('ins')).toHaveText('twice a');
  expect(await text(page)).toBe(TEXT.replace('every day', 'twice a day'));
  const request = (await state(page)).requests.find((r: { feature: string }) => r.feature === 'passage edit');
  expect(request.messages[1].content).toMatch(/Passage:\nFeed the starter every day \[1 @ 2:05\]\.$/);
  // What is said around that second, not the whole video.
  expect(request.messages[0].content).toContain('feed the starter every day');
  expect(request.messages[0].content).not.toContain('line 60');

  await page.getByRole('button', { name: 'Undo this change' }).click();
  await expect(page.getByRole('button', { name: 'Version 4' })).toBeVisible();
  expect(await text(page)).toBe(TEXT);
  await page.getByRole('button', { name: 'See what changed' }).click();
  await expect(changed.locator('ins')).toHaveText('every');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(changed).toHaveCount(0);
});

test('an item of a list, or in your own words', async ({ page, launch }) => {
  await open(page, launch);
  await select(page, 'Keep it warm');
  await expect(page.locator('[data-picked]')).toHaveCount(1);
  await page.getByLabel('What to change in this passage').fill('Say how warm');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'What changed' })).toBeVisible();
  expect(await text(page)).toBe(TEXT.replace('- Keep it warm [2 @ 10:00]', 'Feed the starter twice a day [1 @ 2:05].'));
  expect((await state(page)).requests.at(-1).feature).not.toBe('refining');
});

test('selecting to copy gets in nobody’s way, and a stopped change changes nothing', async ({ page, launch }) => {
  await open(page, launch, { pace: 250, slow: 'passage edit' });
  const box = page.getByRole('form', { name: 'Change this passage' });
  await select(page, 'Bake it');
  await expect(box).toBeVisible();
  expect(await page.evaluate(() => getSelection()!.toString())).toContain('ake it');
  await page.keyboard.press('Escape');
  await expect(box).toHaveCount(0);
  await expect(page.locator('[data-picked]')).toHaveCount(0);

  await select(page, 'Bake it');
  await box.getByRole('button', { name: 'Simpler' }).click();
  await expect(page.getByText('Changing this passage.')).toBeVisible();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByText('Stopped. The document is unchanged.')).toBeVisible();
  expect(await text(page)).toBe(TEXT);
});

test('a document becomes another one, from the words it has now', async ({ page, launch }) => {
  await open(page, launch);
  await page.getByRole('button', { name: 'Turn into' }).click();
  await expect(page.getByRole('menuitem', { name: 'Blog post' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'LinkedIn post' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('LinkedIn post: Sourdough');
  await expect(page.getByRole('button', { name: /^Source 1 at 2:05/ })).toBeVisible();
  const s = await state(page);
  expect(s.contents).toHaveLength(2);
  expect(s.contents[0]).toMatchObject({ typeId: 'linkedin-post', projectId: s.projects[0].id });
  const request = s.requests.find((r: { feature: string }) => r.feature === 'converting');
  expect(request.messages[1].content).toContain('Keep it warm');
  expect(JSON.stringify(request)).not.toContain('line 60');
  await page.getByRole('button', { name: 'sourdough', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Documents 2' })).toBeVisible();
});

test('an answer goes on while another project is open, and is there on the way back', async ({ page, launch }) => {
  await launch({ pace: 250, slow: 'chat' });
  await searched(page);
  await page.getByRole('tab', { name: 'Chat' }).click();
  await page.getByRole('textbox', { name: 'Your question' }).fill('Why?');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Stop answering' })).toBeVisible();
  await page.getByRole('link', { name: 'Home' }).click();
  await page.getByRole('combobox', { name: 'Topic or YouTube link' }).fill('https://youtu.be/dQw4w9WgXcQ');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '1 selected video' })).toBeVisible();
  // Back while it is still being written.
  await page.getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('link', { name: 'sourdough' }).click();
  await page.getByRole('tab', { name: 'Chat' }).click();
  await expect(page.getByText('Why?', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop answering' })).toBeVisible();
  // And away again: it is announced.
  await page.getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('link', { name: 'Linked video' }).click();
  await expect(page.getByText('Your answer is ready')).toBeVisible();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByText('Bake it hot').first()).toBeVisible();
  await expect(page.getByText('Why?', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Your answer is ready')).toHaveCount(0);
  expect((await state(page)).messages).toHaveLength(2);
});
