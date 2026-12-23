import { expect, searched, test } from './fake';

test('the overview says what a selection rests on, and what was used of it', async ({ page, launch }) => {
  await launch();
  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveCount(0);
  await searched(page);
  // Numbers sit behind icons, and are still read out in words.
  await expect(page.getByRole('listitem').filter({ hasText: 'Channel' }).first()).toContainText(/views/);
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByText('2 of 3 videos come from Channel 1, so its view weighs most.')).toBeVisible();
  await expect(page.getByText('Nothing written')).toHaveCount(3);
  await page.getByRole('tab', { name: 'Chat' }).click();
  await page.getByRole('textbox', { name: 'Your question' }).fill('How?');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Copy answer' })).toBeVisible();
  await page.getByRole('tab', { name: 'Overview' }).click();
  await expect(page.getByText('1 video is never cited in what was written here.')).toBeVisible();
  const cited = page.getByRole('columnheader', { name: 'Cited' });
  const last = page.getByRole('row').last();
  await cited.getByRole('button').click();
  await expect(cited).toHaveAttribute('aria-sort', 'descending');
  await expect(last).toContainText('Never');
  await cited.getByRole('button').click();
  await expect(cited).toHaveAttribute('aria-sort', 'ascending');
  await expect(last).not.toContainText('Never');
  await page.getByRole('row').last().getByRole('button', { name: /^Play / }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});
