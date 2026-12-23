import type { Page } from '@playwright/test';
import { expect, searched, state, test } from './fake';

const tab = (page: Page, name: string) => page.getByRole('tab', { name });
const write = async (page: Page, what: string, button: string) => {
  await page.getByText(what, { exact: true }).click();
  await page.getByRole('button', { name: button }).click();
  await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible();
};

test('a document has the page to itself, and its project opens on it from then on', async ({ page, launch }) => {
  await launch();
  await searched(page);
  await page.getByRole('button', { name: 'Write a document' }).click();
  await write(page, 'Blog post', 'Write blog post');
  await expect(page).toHaveURL(/workspace\/?\?project=.*&tab=documents&doc=/);
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sourdough', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'sourdough', exact: true }).click();
  await expect(tab(page, 'Documents 1')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: /^Sourdough Blog post from 3 videos/ })).toContainText('Feed the starter daily.');
  await page.getByRole('button', { name: 'New document' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'New document' }).click();
  await write(page, 'Instagram caption', 'Write Instagram caption');

  // A post is copied as it reads, without the citations.
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect.poll(async () => (await state(page)).copied.length).toBe(1);
  const { text } = (await state(page)).copied[0];
  expect(text).toContain('Feed the starter daily.');
  expect(text).not.toMatch(/@ \d|#/);

  await page.getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('link', { name: 'sourdough' }).click();
  await expect(tab(page, 'Documents 2')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Earlier' })).toBeVisible();
  await page.getByRole('link', { name: 'Home' }).click();
  await page.getByRole('button', { name: /^Sourdough Instagram caption in sourdough/ }).click();
  await expect(page).toHaveURL(/doc=/);
});

test('a document goes on while something else is opened, and says when it is ready', async ({ page, launch }) => {
  await launch({ pace: 60 });
  await searched(page);
  await page.getByRole('button', { name: 'Write a document' }).click();
  await page.getByRole('button', { name: 'Write report' }).click();
  await expect(page.getByText('Writing your report. You can leave this page.')).toBeVisible();
  await tab(page, 'Sources').click();
  await expect(page.getByRole('tab', { name: 'Documents' }).getByLabel('Working')).toBeVisible();
  // Another project takes over the workspace.
  await page.getByRole('link', { name: 'Home' }).click();
  await page.getByRole('combobox', { name: 'Topic or YouTube link' }).fill('https://youtu.be/dQw4w9WgXcQ');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: '1 selected video' })).toBeVisible();
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('heading', { name: 'Sourdough', exact: true })).toBeVisible();
  const s = await state(page);
  expect(s.contents).toHaveLength(1);
  expect(s.contents[0].content).toContain('Feed | 1 day');
  await expect(page.getByRole('button', { name: 'sourdough', exact: true })).toBeVisible();
});

test('an answer can be kept as a document', async ({ page, launch }) => {
  await launch();
  await searched(page);
  await tab(page, 'Chat').click();
  await page.getByRole('button', { name: /starter alive/ }).click();
  await expect(page.getByText('1 of 2 citations may not hold up')).toBeVisible();
  await page.getByRole('button', { name: 'Save as document' }).click();
  await expect(tab(page, 'Documents 1')).toBeVisible();
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('How do I keep a starter alive?');
  // What was found out about its citations comes along.
  await expect(page.getByText('1 of 2 citations may not hold up')).toBeVisible();
});

test('a long document has an outline, and its tools stay in view', async ({ page, launch }) => {
  await launch();
  await searched(page);
  await page.getByRole('button', { name: 'Write a document' }).click();
  await write(page, 'Comparison', 'Write comparison');
  await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Document text, in Markdown').fill(`# Long\n\n${['One', '**Two** [1 @ 2:05]', 'Three'].map((h) => `## ${h}\n\n${'Words that fill the page.\n\n'.repeat(30)}`).join('')}`);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('button', { name: 'Two', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^Two/ })).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'One' })).not.toBeInViewport();
  await expect(page.getByRole('button', { name: 'Export' })).toBeInViewport();
});
