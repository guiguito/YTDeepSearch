import { expect, searched, state, test } from './fake';

const ready = { found: true, signedIn: true };

test('a tool the user already has does everything but illustrations, without a key', async ({ page, launch }) => {
  await launch({ key: false, clis: { claude: ready } }, '/settings');
  const choice = page.getByRole('radiogroup', { name: 'Where AI runs' });
  await expect(choice.getByRole('radio', { name: /^OpenRouter .*Needs a key/ })).toBeChecked();
  await expect(choice.getByRole('radio', { name: /^Codex .*Not installed/ })).toBeVisible();
  // Every logo is there and drawn.
  await expect.poll(() => choice.locator('img').evaluateAll((all) => all.map((i) => (i as HTMLImageElement).naturalWidth > 0))).toEqual([true, true, true, true, true]);
  await choice.getByRole('radio', { name: /^Claude Code .*Ready/ }).click();
  await expect(page.getByText('at your own risk')).toBeVisible();
  await page.getByLabel('Model for Claude Code').fill('opus');
  await page.getByLabel('Model for Claude Code').blur();
  await expect.poll(async () => (await state(page)).settings).toMatchObject({ provider: 'claude', cliModels: { claude: 'opus' } });

  await page.getByRole('link', { name: 'Home' }).click();
  await searched(page);
  await page.getByRole('tab', { name: 'Chat' }).click();
  await page.getByRole('button', { name: /starter alive/ }).click();
  await expect(page.getByText('claude-sonnet-5-6', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Documents' }).click();
  await expect(page.getByText('With Claude Code (opus), in your plan')).toBeVisible();
  await page.getByRole('button', { name: 'Write report' }).click();
  await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New illustration' })).toBeDisabled();
  await page.getByRole('link', { name: /^Usage \$0\.00/ }).click();
  await expect(page.getByText('In your plan').first()).toBeVisible();
});

test('says how to install it and sign in, and notices when that is done', async ({ page, launch }) => {
  await launch({ key: false, settings: { provider: 'vibe' }, clis: { codex: { found: true, signedIn: false } } });
  await expect(page.getByText('Vibe is not ready. See Settings, under AI.')).toBeVisible();
  await page.getByRole('link', { name: 'Set up AI' }).click();
  const steps = page.getByRole('region', { name: 'Set up Vibe' });
  await expect(steps.getByRole('heading')).toHaveText('Install Vibe, then sign in');
  await steps.getByRole('button', { name: 'Copy: vibe --setup' }).click();
  await expect.poll(async () => (await state(page)).copied).toEqual([{ text: 'vibe --setup' }]);

  // Google has a rule about this very use.
  await expect(page.getByText('raw model proxy')).toHaveCount(0);
  await page.getByRole('radio', { name: /^Antigravity/ }).click();
  await expect(page.getByText(/raw model proxy.*It can suspend your access to Antigravity/)).toBeVisible();
  await expect(page.getByRole('region', { name: 'Set up Antigravity' })).toContainText('agy login');

  await page.getByRole('radio', { name: /^Codex .*Not signed in/ }).click();
  await expect(page.getByRole('region', { name: 'Set up Codex' })).toContainText('codex login');
  await expect(page.getByRole('region', { name: 'Set up Codex' })).not.toContainText('npm install');
  await page.evaluate(() => { (window as unknown as { fake: { clis: object } }).fake.clis = { codex: { found: true, signedIn: true } }; });
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByRole('region', { name: 'Set up Codex' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('button', { name: 'Deep research' })).toBeVisible();
});

test('deep research is limited by videos, not money', async ({ page, launch }) => {
  await launch({ key: false, settings: { provider: 'codex' }, clis: { codex: ready }, slow: 'research report', pace: 150 }, '/research');
  await page.getByLabel('Your question').fill('Is a heat pump worth it?');
  await expect(page.getByLabel('Budget')).toHaveCount(0);
  await page.getByLabel('Videos to read, at most').selectOption('10');
  await page.getByRole('button', { name: 'Start research' }).click();
  await expect(page.getByRole('heading', { name: 'Up to 10 videos, in your plan' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'It depends on the radiators' }).first()).toBeVisible();
});

test('the first launch offers the same choice', async ({ page, launch }) => {
  await launch({ key: false, setupDone: false, clis: { claude: ready } });
  await page.getByRole('button', { name: 'Get started' }).click();
  await expect(page.getByLabel('OpenRouter API key')).toBeVisible();
  await page.getByRole('radio', { name: /^Claude Code/ }).click();
  await expect(page.getByLabel('OpenRouter API key')).toHaveCount(0);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('AI picks the best videos')).toBeVisible();
});
