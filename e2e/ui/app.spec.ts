import { expect, searched, state, test, youtube, YOUTUBE_API } from './fake';

test.describe('setup', () => {
  test('refuses a bad key, accepts a good one, and is shown once', async ({ page, launch }) => {
    await launch({ key: false, setupDone: false });
    await expect(page.getByRole('heading', { name: 'The answer is somewhere in 30 videos' })).toBeVisible();
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page.getByRole('heading', { name: 'Connect your AI' })).toBeFocused();
    await page.getByLabel('OpenRouter API key').fill('nope');
    await page.getByRole('button', { name: 'Save key' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'did not accept' })).toBeVisible();
    await page.getByLabel('OpenRouter API key').fill('sk-or-good');
    await page.getByRole('button', { name: 'Save key' }).click();
    // The last step is a real search.
    await expect(page.getByRole('combobox', { name: 'Topic or YouTube link' })).toBeFocused();
    await page.getByRole('button', { name: 'How sourdough works' }).click();
    await expect(page.getByRole('heading', { name: '3 selected videos' })).toBeVisible();
    // Or the reload would cut off the page's own move to its address.
    await expect(page).toHaveURL(/tab=/);
    await page.reload();
    await expect(page.getByRole('link', { name: 'Home' })).toBeVisible();
  });

  test('can be done without a key, and goes back', async ({ page, launch }) => {
    await launch({ key: false, setupDone: false });
    await page.getByRole('button', { name: 'Get started' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Get started' }).click();
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page.getByText('Without AI you can search')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Change models' })).toBeHidden();
    await page.getByRole('combobox').fill('https://www.youtube.com/playlist?list=empty');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'private or empty' })).toBeVisible();
    await page.getByRole('button', { name: 'Go to the home screen' }).click();
    await expect(page.getByRole('heading', { name: 'What do you want to learn?' })).toBeVisible();
  });

  test('a saved key skips its step; recommended models come first and any other can be found', async ({ page, launch }) => {
    await launch({ setupDone: false });
    await expect(page.getByRole('list', { name: 'Setup' }).getByRole('listitem')).toHaveCount(2);
    await page.getByRole('button', { name: 'Get started' }).click();
    await page.getByRole('button', { name: 'Change models' }).click();
    await page.getByRole('button', { name: /Mistral 5 Flash/ }).click();
    const rows = page.getByRole('dialog').getByRole('listitem');
    await expect(rows.nth(0)).toContainText('Mistral 5 Flash');
    await expect(rows.nth(1)).toContainText('DeepSeek V4.1 Flash');
    await page.getByRole('textbox', { name: 'Search models' }).fill('zeta');
    await expect(rows).toHaveCount(1);
    await rows.getByRole('button').click();
    await expect(page.getByRole('button', { name: /Zeta Large/ })).toBeVisible();
    await expect.poll(async () => (await state(page)).settings.textModel).toBe('acme/zeta-large');
  });
});

test.describe('search', () => {
  test('plans searches, picks videos, reads captions and saves a project', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await expect(page.getByRole('heading', { name: 'sourdough starter' })).toBeVisible();
    await expect(page.getByText('Picked by AI.')).toHaveCount(3);
    await expect(page).toHaveURL(/project=/);
    const s = await state(page);
    expect(s.projects).toHaveLength(1);
    expect(s.projects[0].videos).toHaveLength(3);
    // The history keeps the user's words, not the AI's queries.
    expect(s.searches).toEqual(['sourdough']);
    await page.reload();
    await expect(page.getByRole('heading', { name: '3 selected videos' })).toBeVisible();
  });

  test('works without a key: plain search, videos chosen by hand', async ({ page, launch }) => {
    await launch({ key: false });
    await expect(page.getByText('Without an OpenRouter key, or a tool like Claude Code')).toBeVisible();
    await page.getByRole('combobox').fill('knots');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'knots', exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^Add knots/ }).first().click();
    await expect(page.getByRole('heading', { name: '1 selected video' })).toBeVisible();
    expect((await state(page)).requests).toHaveLength(0);
  });

  test('says so when AI fails, and still searches', async ({ page, launch }) => {
    const down = { code: 'no_credit', message: 'Your OpenRouter account is out of credit.' };
    await launch({ failFeature: { 'search planning': down, 'video selection': down, 'related searches': down } });
    await page.getByRole('combobox').fill('knots');
    await page.keyboard.press('Enter');
    await expect(page.getByText(/AI could not pick videos.*out of credit/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Add knots/ })).toHaveCount(12);
  });

  test('suggestions can be picked with the keyboard', async ({ page, launch }) => {
    await launch({ key: false });
    await page.getByRole('combobox').fill('knots');
    await expect(page.getByRole('option')).toHaveCount(2);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'knots tips', exact: true })).toBeVisible();
  });

  test('a pasted link opens that video, a bad one explains itself', async ({ page, launch }) => {
    await launch();
    await page.getByRole('combobox').fill('https://youtube.com/x');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'not a YouTube video link' })).toBeVisible();
    await page.getByRole('combobox').fill('https://youtu.be/dQw4w9WgXcQ');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: '1 selected video' })).toBeVisible();
  });

  test('add, remove, show more', async ({ page, launch }) => {
    await launch({ key: false });
    await page.getByRole('combobox').fill('knots');
    await page.keyboard.press('Enter');
    const add = page.getByRole('button', { name: /^Add knots/ });
    await expect(add).toHaveCount(12);
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(add).toHaveCount(24);
    await page.getByRole('button', { name: 'Show more' }).click();
    await expect(page.getByRole('button', { name: 'Show more' })).toHaveCount(0);
    await add.first().click();
    await add.first().click();
    await expect(page.getByRole('heading', { name: '2 selected videos' })).toBeVisible();
    await page.getByRole('region', { name: 'Selected videos' }).getByRole('button', { name: /^Remove/ }).first().click();
    await expect(page.getByRole('heading', { name: '1 selected video' })).toBeVisible();
    await expect.poll(async () => (await state(page)).projects[0].videos.length).toBe(1);
  });

  test('a video without captions says what that means', async ({ page, launch }) => {
    await launch({ key: false, fail: { youtube_transcript: { code: 'no_captions', message: 'This video has no captions.' } } });
    await page.getByRole('combobox').fill('knots');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /^Add knots/ }).first().click();
    await expect(page.getByText('AI will only see its title and description.')).toBeVisible();
  });
});

test.describe('chat', () => {
  test('answers with citations that play the video from that moment', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('button', { name: 'Ask about these videos' }).click();
    await page.getByRole('button', { name: 'How do I keep a starter alive?' }).click();
    await expect(page.getByText('mistral-5-flash, $0.0012')).toBeVisible();
    // A source that does not exist stays plain text.
    await expect(page.getByText('[9 @ 1:00]')).toBeVisible();
    await page.getByRole('button', { name: /^Source 1 at 2:05/ }).click();
    const line = page.getByRole('dialog').locator('[aria-current=true]');
    await expect(line).toContainText('feed the starter every day');
    await expect(line).toBeInViewport();
    const player = page.frameLocator('iframe[title^="Video:"]');
    await expect(player.getByText(/playing vid\d+ at 125/)).toBeVisible();
    // The transcript follows the video, and a line moves the video.
    await page.frames().find((f) => f.url().includes('/player'))!.evaluate('player.at = 130');
    await expect(line).toContainText('line 26');
    await page.getByRole('dialog').getByRole('button', { name: /\d line 30$/ }).click();
    await expect(player.getByText(/playing vid\d+ at 150/)).toBeVisible();
    await page.getByRole('button', { name: 'Open on YouTube' }).click();
    await expect.poll(async () => (await state(page)).opened[0]).toMatch(/watch\?v=vid\d+&t=15\ds$/);
    await page.keyboard.press('Escape');

    const request = (await state(page)).requests.find((r: { feature: string }) => r.feature === 'chat');
    expect(request.messages[0].content).toContain('(2:00)');
    await page.reload();
    await expect(page.getByRole('button', { name: /^Source 1 at 2:05/ })).toBeVisible();
  });

  test('can be stopped, and keeps going while another page is open', async ({ page, launch }) => {
    await launch({ pace: 60 });
    await searched(page);
    await page.getByRole('tab', { name: 'Chat' }).click();
    await page.getByRole('textbox', { name: 'Your question' }).fill('Why?');
    await page.keyboard.press('Enter');
    await page.getByRole('link', { name: 'Documents' }).click();
    await expect.poll(async () => (await state(page)).messages.length).toBe(2);
    await page.getByRole('link', { name: 'Projects' }).click();
    await page.getByRole('link', { name: 'sourdough' }).click();
    await page.getByRole('tab', { name: 'Chat' }).click();
    await expect(page.getByText('Bake it hot').first()).toBeVisible();

    await page.getByRole('textbox', { name: 'Your question' }).fill('And then?');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Stop answering' }).click();
    await expect(page.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();
    expect((await state(page)).usage.filter((u: { status: string }) => u.status === 'stopped')).toHaveLength(1);
  });

  test('a failed answer can be retried and leaves nothing behind', async ({ page, launch }) => {
    await launch({ failFeature: { chat: { code: 'rate_limited', message: 'This model is busy. Try again in a moment.' } } });
    await searched(page);
    await page.getByRole('tab', { name: 'Chat' }).click();
    await page.getByRole('textbox', { name: 'Your question' }).fill('Why?');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert').filter({ hasText: 'This model is busy' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    expect((await state(page)).messages).toHaveLength(0);
  });
});

test.describe('watching', () => {
  test('plays a search result without adding it', async ({ page, launch }) => {
    await launch({ key: false });
    await page.getByRole('combobox').fill('knots');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /^Play knots/ }).first().click();
    await expect(page.frameLocator('iframe').getByText(/playing vid\d+ at 0/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('iframe')).toHaveCount(0);
    expect((await state(page)).opened).toEqual([]);
  });

  for (const [name, script, says] of [
    ['a video its creator keeps on YouTube', youtube(150), 'The creator only lets this video play on YouTube.'],
    ['no connection', null, 'YouTube could not be reached.'],
  ] as const) {
    test(`${name} is explained, with a way to watch`, async ({ page, launch }) => {
      await launch({ key: false });
      await page.route(YOUTUBE_API, (r) => (script ? r.fulfill({ contentType: 'text/javascript', body: script }) : r.abort()));
      await page.getByRole('combobox').fill('knots');
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: /^Play knots/ }).first().click();
      await expect(page.getByRole('alert').filter({ hasText: says })).toBeVisible();
      await page.getByRole('dialog').getByRole('button', { name: /\d line 3$/ }).click();
      await page.getByRole('button', { name: 'Watch on YouTube' }).click();
      await expect.poll(async () => (await state(page)).opened).toEqual([expect.stringMatching(/&t=15s$/), expect.stringMatching(/watch\?v=vid\d+$/)]);
    });
  }
});

test.describe('writing', () => {
  test('writes, saves, revises, restores, illustrates and exports', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('tab', { name: 'Documents' }).click();
    await page.getByText('Blog post', { exact: true }).click();
    await expect(page.getByText(/With Mistral 5 Flash, about \$0\.00/)).toBeVisible();
    await page.getByRole('button', { name: 'Write blog post' }).click();
    await expect(page.getByRole('heading', { name: 'Sourdough', exact: true })).toBeVisible();
    // The model's remote image is never loaded.
    await expect(page.locator('img[src*=evil]')).toHaveCount(0);
    await expect(page.getByRole('group', { name: 'Moments used from source 1' }).getByRole('button')).toHaveCount(2);

    await page.getByRole('button', { name: 'Shorter' }).click();
    // What changed is shown first.
    await expect(page.getByRole('region', { name: 'What changed' }).locator('ins').first()).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('heading', { name: 'Sourdough, shorter' })).toBeVisible();
    await page.getByRole('button', { name: 'Version 2' }).click();
    await page.getByRole('menuitem', { name: /First draft/ }).click();
    await expect(page.getByRole('button', { name: 'Version 3' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sourdough', exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'New illustration' }).click();
    await page.getByRole('button', { name: 'Describe it for me' }).click();
    await expect(page.getByLabel('What the image should show')).toHaveValue(/loaf of bread/);
    await page.getByRole('button', { name: 'Create illustration' }).click();
    await expect(page.getByText('Cover', { exact: true })).toBeVisible();

    const files = async (n: number) => {
      await expect.poll(async () => (await state(page)).files.length).toBe(n);
      return (await state(page)).files.at(-1);
    };
    const choose = async (item: string) => {
      await page.getByRole('button', { name: 'Export' }).click();
      await page.getByRole('menuitem', { name: item }).click();
    };
    await choose('Markdown file');
    const md = await files(1);
    expect(md.name).toBe('Sourdough.md');
    expect(md.text).toMatch(/\[\\\[1 @ 2:05\\\]\]\(https:\/\/www\.youtube\.com\/watch\?v=[\w-]+&t=125s\)/);
    await choose('Word document');
    expect((await files(2)).text.slice(0, 2)).toBe('PK');
    await choose('PDF or print');
    expect((await files(3)).name).toBe('print');
    await choose('Web page');
    const html = await files(4);
    expect(html.name).toBe('Sourdough.html');
    expect(html.text).toContain('data:image/png');

    await choose('Copy for Notion or Docs');
    await expect(page.getByText('Copied')).toBeVisible();
    const [rich] = (await state(page)).copied;
    expect(rich.html).toContain('<table>');
    expect(rich.html).toContain('&#38;t=125s');
    expect(rich.text).toContain('## Sources');

    // Asks for the folder once, then writes to it.
    await choose('Save to notes folder');
    await expect(page.getByText('Saved as Sourdough.md')).toBeVisible();
    await page.getByRole('button', { name: 'Show' }).click();
    const s = await state(page);
    expect(s.notesDir).toBe('/Users/me/Vault');
    expect(s.notes[0].text).toMatch(/^---\ntitle: "Sourdough"\ncreated: \d{4}-\d\d-\d\d\nvideos:\n {2}- https/);
    await expect.poll(async () => (await state(page)).opened).toEqual([s.notes[0].key]);
  });

  test('edits by hand are kept, even when leaving without saving', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('tab', { name: 'Documents' }).click();
    await page.getByRole('button', { name: 'Write report' }).click();
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Document text, in Markdown').fill('# Mine');
    await page.getByRole('link', { name: 'Documents' }).click();
    await expect(page.getByText('Your edits were saved')).toBeVisible();
    await page.getByRole('button', { name: /Report in sourdough/ }).click();
    await expect(page.getByRole('heading', { name: 'Mine' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Version 2' })).toBeVisible();
  });

  test('a revision cut off by the model is never saved', async ({ page, launch }) => {
    await launch({ truncate: ['refining'] });
    await searched(page);
    await page.getByRole('tab', { name: 'Documents' }).click();
    await page.getByRole('button', { name: 'Write report' }).click();
    await page.getByRole('button', { name: 'Longer' }).click();
    await expect(page.getByText(/was not saved/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sourdough', exact: true })).toBeVisible();
  });
});

test('projects: rename and delete; documents survive', async ({ page, launch }) => {
  await launch();
  await searched(page);
  await page.getByRole('tab', { name: 'Documents' }).click();
  await page.getByRole('button', { name: 'Write report' }).click();
  await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible();
  await page.getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Options for sourdough' }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill('Bread');
  await page.getByRole('button', { name: 'Rename' }).click();
  await page.getByRole('button', { name: 'Options for Bread' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByText('No projects yet')).toBeVisible();
  await expect(page.getByText('Its documents stay in Documents')).toBeVisible();
  await page.getByRole('link', { name: 'Documents' }).click();
  await expect(page.getByRole('button', { name: /^Sourdough Report/ })).toBeVisible();
});

test('usage: totals, filters, details and CSV', async ({ page, launch }) => {
  await launch({ settings: { monthlyBudget: 0.004 } });
  await searched(page);
  await page.getByRole('tab', { name: 'Chat' }).click();
  await page.getByRole('button', { name: /starter alive/ }).click();
  await expect(page.getByText('Monthly budget reached')).toBeVisible();
  await expect(page.getByText('1 of 2 citations may not hold up')).toBeVisible();
  await page.getByRole('link', { name: /^Usage/ }).click();
  const rows = page.locator('tbody tr').filter({ hasText: 'mistral-5-flash' });
  await expect(rows).toHaveCount(6);
  await page.getByRole('combobox', { name: 'Feature' }).selectOption('chat');
  await expect(rows).toHaveCount(1);
  await rows.getByRole('button').click();
  await expect(page.getByRole('dialog')).toContainText('gen-1');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  await expect(page.getByText('1 row exported')).toBeVisible();
  expect((await state(page)).files[0].text).toContain('cost_usd');
  await page.getByRole('combobox', { name: 'Result' }).selectOption('error');
  await expect(page.getByText('No calls match these filters')).toBeVisible();
});

test('settings: profile reaches the prompt, theme applies, key can be removed', async ({ page, launch }) => {
  await launch({}, '/settings');
  await expect(page.getByText('Version 1.2.3')).toBeVisible();
  await page.getByRole('button', { name: 'Open source licences' }).click();
  await expect.poll(async () => (await state(page)).opened).toEqual(['LICENSES.txt']);
  await page.getByRole('button', { name: 'Choose folder' }).click();
  await expect(page.getByText('/Users/me/Vault')).toBeVisible();
  await page.getByLabel('About you').fill('I teach biology');
  // Navigating by keyboard must not lose the field being edited.
  await page.keyboard.press('ControlOrMeta+1');
  await searched(page);
  await page.getByRole('tab', { name: 'Chat' }).click();
  await page.getByRole('button', { name: /starter alive/ }).click();
  await expect(page.getByText('mistral-5-flash, $0.0012')).toBeVisible();
  expect((await state(page)).requests.find((r: { feature: string }) => r.feature === 'chat').messages[0].content).toContain('I teach biology');

  await page.keyboard.press('ControlOrMeta+,');
  await page.getByLabel('Theme').selectOption('dark');
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Remove key' }).click();
  await expect(page.getByLabel('OpenRouter API key')).toBeVisible();
});

test('local data that cannot be opened is explained', async ({ page, launch }) => {
  await launch({ fail: { settings_get: { code: 'database', message: 'Local database error: disk full' } } });
  await expect(page.getByRole('alert').filter({ hasText: 'disk full' })).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  test(`the logo is drawn for the ${theme} theme`, async ({ page, launch }) => {
    await launch({ settings: { theme } });
    const logo = page.getByRole('navigation').locator('img:visible');
    await expect(logo).toHaveCount(1);
    await expect(logo).toHaveAttribute('src', theme === 'dark' ? '/logo-dark.svg' : '/logo.svg');
  });
}
