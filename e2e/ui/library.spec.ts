import type { Page } from '@playwright/test';
import { expect, searched, state, test } from './fake';

const features = async (page: Page) => (await state(page)).requests.map((r: { feature: string }) => r.feature);

test.describe('ask the library', () => {
  test('finds exact words for free and plays them, then answers with AI', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('link', { name: 'Ask', exact: true }).click();
    await expect(page.getByText('Searches the 3 transcripts saved')).toBeVisible();
    const before = (await features(page)).length;
    await page.getByRole('textbox', { name: 'Question or words' }).fill('feed');
    await expect(page.getByRole('heading', { name: '3 passages in 3 videos' })).toBeVisible();
    await expect(page.locator('mark').first()).toHaveText('feed');
    expect(await features(page)).toHaveLength(before);
    await page.getByRole('button', { name: /please feed the starter/ }).first().click();
    await expect(page.frameLocator('iframe').getByText(/playing vid\d+ at 125/)).toBeVisible();
    await page.keyboard.press('Escape');

    await page.getByRole('textbox', { name: 'Question or words' }).fill('How often do I feed it?');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/ask\/?\?doc=/);
    await expect(page.getByRole('button', { name: /^Source 1 at 2:05/ })).toBeVisible();
    await expect(page.getByText('1 citation checked against the transcripts')).toBeVisible();
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Past answers' })).toBeVisible();
    // They are kept out of the documents.
    await page.getByRole('link', { name: 'Documents' }).click();
    await expect(page.getByText('Nothing written yet')).toBeVisible();
  });

  test('says what to do when there is nothing, or no match', async ({ page, launch }) => {
    await launch({}, '/ask');
    await expect(page.getByText('Nothing to search yet')).toBeVisible();
    await page.getByRole('link', { name: 'Home' }).click();
    await searched(page);
    await page.getByRole('link', { name: 'Ask', exact: true }).click();
    await page.getByRole('textbox', { name: 'Question or words' }).fill('zebra');
    await expect(page.getByText('No transcript contains “zebra”')).toBeVisible();
  });
});

test.describe('citations', () => {
  test('weak ones are marked and explained, once', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('tab', { name: 'Chat' }).click();
    await page.getByRole('button', { name: /starter alive/ }).click();
    await page.getByText('1 of 2 citations may not hold up').click();
    await expect(page.getByText('does not say this: It is about feeding')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Source 2 at 10:00.*May not hold up/ })).toBeVisible();
    await page.reload();
    await expect(page.getByText('1 of 2 citations may not hold up')).toBeVisible();
    expect((await features(page)).filter((f: string) => f === 'citation check')).toHaveLength(1);
  });

  test('are only checked on request when switched off', async ({ page, launch }) => {
    await launch({}, '/settings');
    await page.getByRole('checkbox', { name: /Check citations/ }).click();
    await expect.poll(async () => (await state(page)).settings.checkCitations).toBe(false);
    await page.getByRole('link', { name: 'Home' }).click();
    await searched(page);
    await page.getByRole('tab', { name: 'Chat' }).click();
    await page.getByRole('button', { name: /starter alive/ }).click();
    await page.getByRole('button', { name: 'Check citations' }).click();
    await expect(page.getByText('1 of 2 citations may not hold up')).toBeVisible();
  });
});

test.describe('following', () => {
  test('follow, brief, mark as seen, stop', async ({ page, launch }) => {
    await launch({}, '/following');
    const box = page.getByRole('textbox', { name: 'Channel or topic to follow' });
    await box.fill('nope');
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'not a YouTube channel link' })).toBeVisible();
    await box.fill('@baker');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: '2 new videos' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Following New videos: 2' })).toBeVisible();
    await page.getByRole('button', { name: 'Check now' }).click();
    await expect(page.getByRole('heading', { name: '3 new videos' })).toBeVisible();

    await page.getByRole('button', { name: 'Brief me' }).click();
    await expect(page).toHaveURL(/documents\/?\?doc=/);
    await expect(page.getByRole('heading', { name: 'Rye is back' })).toBeVisible();
    await page.getByRole('link', { name: 'Following' }).click();
    await expect(page.getByRole('heading', { name: 'Nothing new' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Rye is back/ })).toBeVisible();
    await page.getByRole('button', { name: /^@baker/ }).click();
    await expect(page.getByRole('button', { name: /^Study/ })).toHaveCount(4);

    await page.getByRole('button', { name: 'Stop following @baker' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Stop following' }).click();
    await expect(page.getByText('Follow a channel or a topic')).toBeVisible();
  });

  test('a brief finished elsewhere can be opened from there', async ({ page, launch }) => {
    await launch({ pace: 60 }, '/following');
    await page.getByRole('textbox', { name: 'Channel or topic to follow' }).fill('rye bread');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Brief me' }).click();
    await page.getByRole('link', { name: /^Usage/ }).click();
    await expect(page.getByText('Your brief is ready')).toBeVisible();
    await page.getByRole('button', { name: 'Open' }).click();
    await expect(page.getByRole('heading', { name: 'Rye is back' })).toBeVisible();
  });

  test('briefs are only written by themselves when asked to', async ({ page, launch }) => {
    await launch({}, '/following');
    await page.getByRole('textbox', { name: 'Channel or topic to follow' }).fill('rye bread');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Check now' }).click();
    await expect(page.getByRole('heading', { name: '3 new videos' })).toBeVisible();
    expect(await features(page)).toEqual([]);
    await page.getByRole('checkbox', { name: /Write briefs automatically/ }).click();
    await expect.poll(async () => (await state(page)).settings.autoBrief).toBe(true);
    await page.getByRole('button', { name: 'Check now' }).click();
    await expect(page.getByRole('heading', { name: 'Rye is back' })).toBeVisible();
  });
});

test.describe('deep research', () => {
  test('searches, reads, writes a cited report and keeps its videos', async ({ page, launch }) => {
    await launch();
    await page.getByRole('combobox', { name: 'Topic or YouTube link' }).fill('Is a heat pump worth it?');
    await page.getByRole('main').getByRole('button', { name: 'Deep research' }).click();
    await expect(page.getByLabel('Your question')).toHaveValue('Is a heat pump worth it?');
    await expect(page.getByText(/Never exceeded\. Enough for all 30 videos/)).toBeVisible();
    await page.getByRole('button', { name: 'Start research' }).click();
    await expect(page.getByRole('heading', { name: 'It depends on the radiators' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Source 1 at 2:05/ })).toBeVisible();
    // The text shows while it is written, before anything is saved.
    await expect.poll(async () => (await state(page)).contents.length).toBe(1);
    const s = await state(page);
    expect(s.projects).toHaveLength(1);
    expect(s.projects[0].videos.length).toBeGreaterThan(2);
    expect(s.requests.every((r: { projectId: string }) => r.projectId === s.projects[0].id)).toBe(true);
    await page.goto('/research');
    await expect(page.getByRole('heading', { name: 'Past research' })).toBeVisible();
  });

  test('a report goes deeper: new videos, old numbers kept, and what changed is shown', async ({ page, launch }) => {
    await launch({}, '/research');
    await page.getByLabel('Your question').fill('Is a heat pump worth it?');
    await page.getByRole('button', { name: 'Start research' }).click();
    await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible();
    const before = (await state(page)).contents[0];
    expect(before.sources).toHaveLength(1);

    const deeper = page.getByRole('region', { name: 'Go deeper' });
    await deeper.getByLabel('What to look into').fill('insulation');
    await deeper.getByRole('button', { name: 'Go deeper' }).click();
    await expect(page.getByText('2 passages changed since version 1').or(page.getByText('1 passage changed since version 1'))).toBeVisible();
    await expect(page.locator('main').getByText('Insulating first halves the bill')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Version 2' })).toBeVisible();

    const s = await state(page);
    expect(s.contents).toHaveLength(1);
    expect(s.projects).toHaveLength(1);
    const after = s.contents[0];
    expect(after.content).toContain('[1 @ 2:05]');
    expect(after.content).toContain('[2 @ 10:00]');
    expect(after.sources).toHaveLength(2);
    expect(after.sources[0]).toEqual(before.sources[0]);
    expect(after.versions[0].note).toBe('Went deeper: insulation');
    // Nothing is read twice, and the project has the new videos too.
    const read = s.requests.filter((r: { feature: string }) => r.feature === 'research reading').map((r: { messages: { content: string }[] }) => /Video: "(.+?)"/.exec(r.messages[0].content)![1]);
    expect(new Set(read).size).toBe(read.length);
    expect(s.projects[0].videos).toHaveLength(read.length);
    const plan = s.requests.filter((r: { feature: string }) => r.feature === 'research planning').find((r: { messages: { content: string }[] }) => r.messages[0].content.includes('take a finished research report further'));
    expect(plan.messages[0].content).toContain('Look into: "insulation"');
    expect(plan.messages[0].content).toContain('Large radiators help');

    await page.getByRole('button', { name: 'Undo this change' }).click();
    await expect(page.getByRole('button', { name: 'Version 3' })).toBeVisible();
    await expect(page.getByText('Insulating first halves the bill')).toHaveCount(0);
  });

  for (const [how, options] of [['cancelled', { pace: 25 }], ['failing', { fail: { content_save: { code: 'database', message: 'The disk is full.' } } }]] as const) {
    test(`going deeper, ${how}, leaves the report as it was`, async ({ page, launch }) => {
      await launch(options, '/research');
      await page.getByLabel('Your question').fill('Is a heat pump worth it?');
      await page.getByRole('button', { name: 'Start research' }).click();
      await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible({ timeout: 15_000 });
      const before = await state(page);
      await page.getByRole('region', { name: 'Go deeper' }).getByRole('button', { name: 'Go deeper' }).click();
      if (how === 'cancelled') {
        await expect(page.getByRole('heading', { name: 'Going deeper: It depends on the radiators' })).toBeVisible();
        await page.getByRole('button', { name: 'Cancel' }).click();
      } else {
        await expect(page.getByRole('alert').filter({ hasText: 'The disk is full.' })).toBeVisible();
        await page.getByRole('button', { name: 'Back to the report' }).click();
      }
      await expect(page.getByRole('button', { name: 'Version 1' })).toBeVisible();
      const after = await state(page);
      expect([after.contents, after.projects[0].videos]).toEqual([before.contents, before.projects[0].videos]);
    });
  }

  test('cancelling leaves nothing behind', async ({ page, launch }) => {
    await launch({ pace: 150 }, '/research');
    await page.getByLabel('Your question').fill('Is a heat pump worth it?');
    await page.getByRole('button', { name: 'Start research' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('button', { name: 'Start research' })).toBeVisible();
    await expect.poll(async () => (await state(page)).projects.length).toBe(0);
    expect((await state(page)).contents).toHaveLength(0);
  });

  test('a failure says why and keeps the question', async ({ page, launch }) => {
    await launch({ failFeature: { 'research planning': { code: 'no_credit', message: 'Your OpenRouter account is out of credit.' } } }, '/research');
    await page.getByLabel('Your question').fill('Is a heat pump worth it?');
    await page.getByRole('button', { name: 'Start research' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'out of credit' })).toBeVisible();
    await expect(page.getByLabel('Your question')).toHaveValue('Is a heat pump worth it?');
  });
});

test.describe('watching what matters', () => {
  test('key moments are found once, shown on the timeline, and can be played alone', async ({ page, launch }) => {
    await launch();
    await searched(page);
    const open = page.getByRole('button', { name: 'Watch with transcript' }).first();
    await open.click();
    await page.getByRole('button', { name: 'Find the key moments' }).click();
    const player = page.frameLocator('iframe[title^="Video:"]');
    await expect(page.getByRole('group', { name: 'Passages on the timeline' }).getByRole('button')).toHaveCount(2);
    await expect(page.getByRole('tab', { name: 'Key moments 2' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('2m of 20m')).toBeVisible();
    await page.getByRole('checkbox', { name: /Play only the key moments/ }).check();
    await expect(player.getByText(/at 125/)).toBeVisible();
    // Choosing a line outside them plays on from there.
    await page.getByRole('tab', { name: 'Transcript' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /\d line 100$/ }).click();
    await expect(player.getByText(/at 500/)).toBeVisible();
    await page.getByRole('tab', { name: 'Key moments 2' }).click();
    await expect(page.getByRole('checkbox')).not.toBeChecked();
    await page.keyboard.press('Escape');
    await open.click();
    await expect(page.getByRole('region', { name: 'Key moments' })).toBeVisible();
    expect((await features(page)).filter((f: string) => f === 'key moments')).toHaveLength(1);
  });

  test('the video window works from the keyboard', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
    const player = page.frameLocator('iframe[title^="Video:"]');
    await expect(player.getByText(/^playing .* at 0$/)).toBeVisible();
    await page.keyboard.press('k');
    await expect(player.getByText(/^paused/)).toBeVisible();
    await page.keyboard.press(' ');
    await expect(player.getByText(/^playing/)).toBeVisible();

    await page.getByRole('button', { name: 'Find the key moments' }).click();
    await expect(page.getByRole('region', { name: 'Key moments' })).toBeVisible();
    await page.keyboard.press('n');
    await expect(player.getByText(/at 125$/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^2:05 Feeding the starter/ })).toHaveAttribute('aria-current', 'true');
    await page.keyboard.press('n');
    await expect(player.getByText(/at 600$/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next moment' })).toBeDisabled();
    // It has only just begun, so this goes to the one before.
    await page.keyboard.press('p');
    await expect(player.getByText(/at 125$/)).toBeVisible();

    const mark = page.getByRole('button', { name: 'Highlight the line being said' });
    await expect(mark).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('h');
    await expect(mark).toHaveAttribute('aria-pressed', 'true');
    expect((await state(page)).highlights).toHaveLength(1);

    // Typed in a field, the same keys are letters.
    await page.keyboard.press('/');
    await expect(page.getByLabel('Search in this transcript')).toBeFocused();
    await page.keyboard.type('nph k');
    await expect(page.getByLabel('Search in this transcript')).toHaveValue('nph k');
    expect((await state(page)).highlights).toHaveLength(1);
  });

  test('keys come back to the app after a click in the player', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
    await page.frameLocator('iframe[title^="Video:"]').getByText(/^playing/).click();
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('IFRAME');
    await page.getByRole('heading', { name: 'Transcript' }).hover();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('highlights keep a note and become a document', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
    await page.getByRole('button', { name: 'Highlight: feed the starter every day' }).click();
    await page.getByRole('textbox', { name: 'Note on: feed the starter every day' }).fill('Try this');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await state(page)).highlights[0].note).toBe('Try this');
    await page.keyboard.press('Escape');
    await page.getByRole('link', { name: 'Highlights' }).click();
    await expect(page.getByLabel('Note on: feed the starter every day')).toHaveValue('Try this');

    await page.getByRole('button', { name: 'Delete highlight: feed the starter every day' }).click();
    await expect(page.getByText('No highlights yet')).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByLabel('Note on: feed the starter every day')).toHaveValue('Try this');

    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByRole('menuitem', { name: 'Save to notes folder' }).click();
    await expect(page.getByText(/^Saved as Highlights from/)).toBeVisible();
    expect((await state(page)).notes[0].text).toMatch(/- \[2:05\]\(https:.*&t=125s\) feed the starter every day\n {2}- Note: Try this/);

    await page.getByLabel('Format').selectOption('blog-post');
    await page.getByRole('button', { name: 'Write from 1 highlight' }).click();
    await expect(page.getByRole('heading', { name: 'Sourdough', exact: true })).toBeVisible();
    const request = (await state(page)).requests.find((r: { feature: string }) => r.feature === 'writing');
    expect(request.messages[1].content).toContain('Their note: Try this');
    // What is said around the highlight, not the whole video.
    expect(request.messages[0].content).toContain('line 26');
    expect(request.messages[0].content).not.toContain('line 60');
  });

  test('a video without captions can be transcribed here', async ({ page, launch }) => {
    await launch({ key: false, noCaptions: true, pace: 30 });
    await page.getByRole('combobox').fill('knots');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /^Add knots/ }).first().click();
    await expect(page.getByText('downloads a 190 MB speech model')).toBeVisible();
    const go = page.getByRole('button', { name: 'Transcribe on this computer' });
    await go.click();
    await page.getByRole('button', { name: 'Stop' }).click();
    await expect(go).toBeVisible();
    await go.click();
    await page.getByRole('button', { name: 'Watch with transcript' }).click();
    await expect(page.getByText('Captions in English, made on this computer')).toBeVisible();
  });
});

test.describe('captions that are wrong', () => {
  test('a misheard language is pointed out, and the video can be transcribed again', async ({ page, launch }) => {
    await launch({ misheard: true, pace: 20 });
    await searched(page);
    await expect(page.getByText('The captions are in Dutch, which looks wrong.')).toHaveCount(3);
    await page.getByRole('button', { name: 'Check them' }).first().click();
    await expect(page.getByText('These captions are in Dutch, but the video is described in English.')).toBeVisible();
    await page.getByRole('button', { name: 'Transcribe on this computer' }).click();
    // Closing the window does not stop it, and the new words are there when it is done.
    await expect(page.getByText(/Listening/)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('The captions are in Dutch, which looks wrong.')).toHaveCount(2);
    await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
    await expect(page.getByText('Captions in English, made on this computer')).toBeVisible();
    await expect(page.getByText(/described in English/)).toBeHidden();
    // And back.
    await page.getByRole('button', { name: 'Not right?' }).click();
    await page.getByRole('button', { name: 'Use YouTube’s captions' }).click();
    await expect(page.getByText('Captions in Dutch, made by YouTube')).toBeVisible();
  });

  test('any captions can be replaced by hand', async ({ page, launch }) => {
    await launch();
    await searched(page);
    await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
    await page.getByRole('button', { name: 'Find the key moments' }).click();
    await page.getByRole('button', { name: 'Wrong captions?' }).click();
    await expect(page.getByText(/your highlights stay/)).toBeVisible();
    await page.getByRole('button', { name: 'Transcribe on this computer' }).click();
    await expect(page.getByText('Captions in English, made on this computer')).toBeVisible();
    // They were found in the old words.
    await expect(page.getByRole('button', { name: 'Find the key moments' })).toBeVisible();
  });
});

test('a playlist or channel link adds its videos in one go', async ({ page, launch }) => {
  await launch({ key: false });
  await page.getByRole('combobox').fill('https://www.youtube.com/playlist?list=empty');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert').filter({ hasText: 'private or empty' })).toBeVisible();
  await page.getByRole('combobox').fill('@breadschool');
  await page.keyboard.press('Enter');
  await expect(page.getByText('The first 60 of 340 videos')).toBeVisible();
  await page.getByRole('button', { name: 'Add 50 more' }).click();
  await expect(page.getByRole('heading', { name: '50 selected videos' })).toBeVisible();
  await page.getByRole('button', { name: 'Add 10 more' }).click();
  await expect(page.getByRole('heading', { name: '60 selected videos' })).toBeVisible();
  await expect.poll(async () => (await state(page)).projects.map((p: { name: string; videos: unknown[] }) => [p.name, p.videos.length])).toEqual([['Bread school', 60]]);
});

test('someone without a key can look around the example first', async ({ page, launch }) => {
  await launch({ key: false, setupDone: false });
  await page.getByRole('button', { name: 'Look around an example' }).click();
  await expect(page.getByText('How does it survive?')).toBeVisible();
  await page.getByRole('button', { name: /^Source 1 at 2:05/ }).click();
  await expect(page.frameLocator('iframe[title^="Video:"]').getByText(/at 125/)).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Documents' }).click();
  await page.getByRole('button', { name: /^Touching the Sun/ }).click();
  await expect(page.getByRole('button', { name: 'Export' })).toBeVisible();
  expect((await state(page)).settings.setupDone).toBe(true);
  // From Home it opens the same one again, and is only offered while there is nothing else.
  await page.getByRole('link', { name: 'Home' }).click();
  await expect(page.getByRole('link', { name: 'Example', exact: true })).toBeVisible();
  await expect(page.getByText('New here?')).toBeHidden();
});

test('the example is offered on an empty home screen, and a failure is explained', async ({ page, launch }) => {
  await launch({ fail: { example_add: { code: 'database', message: 'disk full' } } });
  await page.getByRole('button', { name: 'Open the example' }).click();
  await expect(page.getByText('disk full')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Open the example' })).toBeEnabled();
});
