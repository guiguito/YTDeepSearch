// End to end on the real app: real window, Rust core, SQLite and files. Only OpenRouter
// and yt-dlp are replaced. Build first with `npm run app:debug`, then `npm run test:native`.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './app.mjs';
import { assistant } from './assistant.mjs';
import { mockOpenRouter } from './openrouter.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const windows = process.platform === 'win32';
const binary = join(here, '../../src-tauri/target/debug', windows ? 'yt-deepsearch.exe' : 'yt-deepsearch');
assert(existsSync(binary), 'Build the app first: npm run app:debug');

const dir = mkdtempSync(join(tmpdir(), 'yds-e2e-'));
const saves = join(dir, 'saves');
mkdirSync(saves);
const notes = join(dir, 'notes');
mkdirSync(notes);
const ytdlp = join(dir, windows ? 'yt-dlp.cmd' : 'yt-dlp');
const script = join(here, 'ytdlp.mjs');
writeFileSync(ytdlp, windows ? `@"${process.execPath}" "${script}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`);
chmodSync(ytdlp, 0o755);

// A home folder with both Claudes in it, so the user's own is never touched.
const home = join(dir, 'data', 'home');
mkdirSync(join(home, '.local', 'bin'), { recursive: true });
mkdirSync(join(home, 'config', 'Claude'), { recursive: true });
const desktop = join(home, 'config', 'Claude', 'claude_desktop_config.json');
writeFileSync(desktop, '{"preferences":{"sidebar":true}}');
const claude = join(home, '.local', 'bin', windows ? 'claude.cmd' : 'claude');
writeFileSync(claude, windows ? `@"${process.execPath}" "${join(here, 'claude.mjs')}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${join(here, 'claude.mjs')}" "$@"\n`);
chmodSync(claude, 0o755);

const router = await mockOpenRouter();
const env = { YDS_DATA_DIR: join(dir, 'data'), YDS_SAVE_DIR: saves, YDS_NOTES_DIR: notes, YDS_YTDLP: ytdlp, YDS_OPENROUTER_URL: router.url, YDS_OPENROUTER_KEY: '' };
let app;
const step = async (name, fn) => {
  const t = Date.now();
  await fn();
  console.log(`ok  ${name} (${Date.now() - t} ms)`);
};
const watch = () => app.run(() => {
  window.problems = [];
  // macOS calls a window hidden while another covers it, and the app then stops looking for changes.
  Object.defineProperty(document, 'hidden', { get: () => false });
  addEventListener('error', (e) => window.problems.push(e.message));
  addEventListener('unhandledrejection', (e) => window.problems.push(String(e.reason?.message ?? e.reason)));
  // Thumbnails of made-up videos do not exist, and that is not a policy problem.
  document.addEventListener('securitypolicyviolation', (e) => window.problems.push(`CSP ${e.violatedDirective} ${e.blockedURI}`));
  return true;
});
const clean = async () => assert.deepEqual(await app.run(() => window.problems), []);
const file = (end) => { const f = readdirSync(saves).find((n) => n.endsWith(end)); assert(f, `no ${end} in ${readdirSync(saves)}`); return readFileSync(join(saves, f)); };

try {
  app = await launch(binary, { ...env, YDS_DATA_DIR: join(dir, 'example') });
  await step('the example opens without a key', async () => {
    await app.sees('The answer is somewhere in 30 videos');
    await watch();
    await app.click('Look around an example');
    await app.sees('How does the spacecraft survive the heat?');
    await app.sees('checked against the transcripts');
    await app.click('Source 1 at 1:07');
    await app.sees('uploaded by the creator');
    await app.click('Close');
    await app.click('Documents', '[role=tablist]');
    await app.click('What Touching the Sun');
    await app.sees('may not hold up');
    await app.pick('Export', 'Web page');
    await app.sees('File saved');
    const html = file('.html').toString();
    assert.match(html, /<a class="cite weak" title=/);
    assert.match(html, /youtube\.com\/watch\?v=LkaLfbuB_6E&#38;t=167s/);
    await app.pick('Export', 'Save to notes folder');
    await app.sees('Saved as What Touching the Sun Revealed About Our Star.md');
    const note = join(notes, 'What Touching the Sun Revealed About Our Star.md');
    assert.match(readFileSync(note, 'utf8'), /^---\ntitle: "What Touching/);
    writeFileSync(note, 'my own words');
    await app.pick('Export', 'Save to notes folder');
    await app.sees('left alone');
    assert.equal(readFileSync(note, 'utf8'), 'my own words');
    await app.click('Projects', 'nav');
    await app.pick('Options for Example', 'Delete');
    await app.sees('No projects yet');
    await app.click('Documents', 'nav');
    await app.sees('Nothing written yet');
    await clean();
  });
  await step('first run asks for a key and checks it', async () => {
    await app.close();
    app = await launch(binary, env);
    await app.sees('The answer is somewhere in 30 videos');
    await watch();
    await app.click('Get started');
    await app.fill('#api-key', 'sk-or-wrong');
    await app.click('Save key');
    await app.sees('rejected your API key');
    await app.fill('#api-key', 'sk-or-test');
    await app.click('Save key');
    await app.sees('What do you want to learn first?');
    await app.click('Go to the home screen');
    await app.until('the home screen', () => !!document.querySelector('nav'));
  });
  await step('search, AI selection, captions', async () => {
    await app.fill('[role=combobox]', 'alpha');
    await app.submit('[role=combobox]');
    await app.sees('3 selected videos');
    await app.until('three transcripts', () => [...document.querySelectorAll('button')].filter((b) => b.innerText === 'Watch with transcript').length === 3);
  });
  await step('filters reach YouTube', async () => {
    await app.run(() => {
      const el = document.querySelector('select[aria-label=Length]');
      el.value = 'long';
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    });
    await app.sees('EgQQARgC');
    await app.click('Clear filters');
  });
  await step('the video window shows what YouTube knows', async () => {
    await app.click('Watch with transcript');
    await app.sees('98K subscribers');
    await app.sees('Second part');
    await app.until('the most replayed second', () => [...document.querySelectorAll('button')].some((b) => b.innerText.replace(/\s+/g, ' ').trim() === 'Most replayed 10:00'));
    await app.click('Close');
  });
  await step('what is on screen is read, and can be found', async () => {
    const calls = router.billed.calls;
    await app.click('Watch with transcript');
    await app.click('Read what’s on screen', '[role=dialog]');
    await app.sees('at most, and usually less');
    assert.equal(router.billed.calls, calls, 'nothing is paid before the user agrees');
    await app.click('Read it', '[role=dialog]');
    // Twice as long as usual: a busy computer needs a while to go through a video.
    await app.sees('Blue: 260').catch(() => app.sees('Blue: 260'));
    await app.sees('1 note on what’s on screen');
    assert.equal(router.billed.calls, calls + 2);
    await app.run(() => { window.hits = null; window.__TAURI_INTERNALS__.invoke('library_search', { query: '260', any: false, limit: 9 }).then((h) => { window.hits = h; }); return true; });
    const [hit] = await app.until('it in the library', () => window.hits);
    assert(hit.start > 8 && hit.start < 24 && hit.text.startsWith('[On screen: Red: 420'), JSON.stringify(hit));
    await app.click('Close');
  });
  await step('chat streams, cites and opens the video beside its transcript', async () => {
    await app.click('Chat');
    await app.click('What is alpha?');
    await app.sees('é ü 漢字');
    await app.click('Source 1 at 1:30');
    await app.sees('says line 18');
    await app.until('the player page is allowed to load', () => /^http:\/\/127\.0\.0\.1:\d+\/player\?v=.*&t=90$/.test(document.querySelector('iframe')?.src ?? ''));
    await app.click('Close');
  });
  await step('write, illustrate, export', async () => {
    await app.click('Documents', '[role=tablist]');
    await app.click('Write report');
    await app.sees('Findings');
    await app.click('New illustration');
    await app.click('Describe it for me');
    await app.until('image prompt', () => document.querySelector('#image-prompt')?.value.includes('library'));
    await app.click('Create illustration', '[role=dialog]');
    await app.until('the image file is shown', () => [...document.images].some((i) => /asset/.test(i.src) && i.naturalWidth > 0));
    for (const [item, end] of [['Markdown file', '.md'], ['Word document', '.docx']]) {
      await app.pick('Export', item);
      for (let i = 0; i < 50 && !readdirSync(saves).some((n) => n.endsWith(end)); i++) await new Promise((r) => setTimeout(r, 100));
    }
    assert.match(file('.md').toString(), /## Sources/);
    assert.equal(file('.docx').subarray(0, 2).toString(), 'PK');
  });
  await step('change one passage, then turn the document into another', async () => {
    await app.until('a passage is selected', () => {
      const el = [...document.querySelectorAll('p[data-lines]')].find((p) => p.innerText.length > 10);
      if (!el) return false;
      getSelection().selectAllChildren(el);
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      return true;
    });
    await app.click('Shorter', '[aria-label="Change this passage"]');
    await app.sees('1 passage changed since version 1');
    await app.click('Undo this change');
    await app.sees('Version 3');
    await app.pick('Turn into', 'Blog post');
    await app.sees('Turned into a post');
    await app.sees('Version 1');
  });
  await step('a deleted document comes back whole', async () => {
    const all = () => app.run(() => { window.listed = null; window.__TAURI_INTERNALS__.invoke('contents_list', {}).then((c) => { window.listed = c; }); return true; });
    const listed = async () => { await all(); return app.until('the documents', () => window.listed); };
    const before = await listed();
    await app.click('Documents', 'nav');
    const report = before.find((d) => d.images.length).title;
    await app.click(report, 'main');
    await app.click('Delete document');
    await app.sees('Document deleted');
    assert.equal((await listed()).length, before.length - 1);
    await app.click('Undo');
    await new Promise((r) => setTimeout(r, 3000));
    console.log('DIAG', JSON.stringify({ report, engine: await app.run(() => navigator.userAgent), hidden: await app.run(() => document.visibilityState), cards: await app.run(() => [...document.querySelectorAll('main button')].map((b) => ({ aria: b.ariaLabel, text: b.innerText.slice(0, 60), html: b.outerHTML.slice(0, 700) }))) }));
    await app.until('it is back', (t) => [...document.querySelectorAll('main button')].some((b) => (b.ariaLabel ?? b.innerText).startsWith(t)), report);
    assert.deepEqual(await listed(), before);
    await app.click(report, 'main');
    await app.until('its illustration still loads', () => [...document.images].some((i) => /asset/.test(i.src) && i.naturalWidth > 0));
  });
  await step('ask the library: exact words, then AI', async () => {
    await app.click('Ask', 'nav');
    await app.sees('Searches the 3 transcripts');
    await app.fill('[aria-label="Question or words"]', 'line 18');
    await app.sees('3 videos');
    await app.submit('[aria-label="Question or words"]');
    await app.sees('It is on line 18');
    await app.sees('1 citation checked against the transcripts');
  });
  await step('follow a channel and get a brief', async () => {
    await app.click('Following', 'nav');
    await app.fill('[aria-label="Channel or topic to follow"]', '@someone');
    await app.submit('[aria-label="Channel or topic to follow"]');
    await app.sees('3 new videos');
    await app.click('Brief me');
    await app.sees('Fresh uploads');
    // Its own page, which opens once it is written. Leaving at that moment would be undone.
    await app.sees('Version 1');
  });
  await step('deep research, start to finish', async () => {
    await app.click('Home', 'nav');
    await app.click('Deep research', 'main');
    await app.fill('#question', 'What is delta?');
    await app.click('Start research');
    // Its own page, not the text while it is being written.
    await app.sees('Version 1');
    await app.sees('Delta explained');
  });
  await step('the report goes deeper', async () => {
    await app.click('Go deeper', '[aria-label="Go deeper"]');
    await app.sees('changed since version 1');
    await app.sees('Epsilon adds to it');
    await app.click('Done');
    await app.sees('Version 2');
    await app.click('Source 2 at 1:30');
    await app.sees('says line 18');
    await app.click('Close');
  });
  await step('a video sent from the browser opens', async () => {
    // As the system hands it over. Nothing but YouTube gets through.
    const send = (page) => app.run((p) => { window.__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'deep-link://new-url', payload: [`yt-deepsearch://open?url=${encodeURIComponent(p)}`] }); return true; }, page);
    const here = await app.run(() => location.href);
    await send('https://evil.example/watch?v=vid00000321');
    await app.sees('Open a video, playlist or channel on YouTube first');
    await send('https://www.youtube.com/watch?v=vid00000321&t=9s');
    await app.sees('1 selected video');
    await app.run(() => { window.page = null; window.__TAURI_INTERNALS__.invoke('bookmark_open', {}).then((p) => { window.page = p; }); return true; });
    const html = await (await fetch(await app.until('the page with the bookmark', () => window.page))).text();
    assert.match(html, /Drag this button/);
    await app.run((h) => { location.href = h; return true; }, here);
    await app.sees('Version 2');
    await watch();
  });
  await step('key moments and highlights', async () => {
    await app.click('Source 1 at 1:30');
    await app.click('Find the key moments');
    await app.sees('The first point');
    await app.click('Transcript', '[role=dialog]');
    await app.until('the line can be marked', () => { const b = [...document.querySelectorAll('[aria-pressed]')].find((x) => /line 18$/.test(x.ariaLabel ?? '')); b?.click(); return !!b; });
    await app.until('it is marked', () => !!document.querySelector('[aria-pressed=true]'));
    await app.click('Close');
    await app.click('Highlights', 'nav');
    await app.sees('Write from 1 highlight');
  });
  await step('anything can be found from the keyboard', async () => {
    const key = () => app.run(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, ctrlKey: true, cancelable: true })));
    await key();
    await app.fill('[aria-label="Find anything"]', 'says line 18');
    await app.sees('Said in a video');
    await app.fill('[aria-label="Find anything"]', 'topic part');
    await app.until('a video by its title', () => [...document.querySelectorAll('[role=option]')].some((o) => /^Topic part \d+/.test(o.innerText)));
    await key();
    // Not whether it is gone: macOS pauses the animation while another window covers this one.
    await app.until('it closes', () => !document.querySelector('[role=dialog][data-state=open]'));
    // The player itself needs YouTube, so the place in the video is told by hand.
    await app.run(() => { const id = document.querySelector('img[src*="/vi/"]')?.src.match(/vi\/([^/]+)/)?.[1]; window.__TAURI_INTERNALS__.invoke('watched_set', { videoId: id ?? 'vid00000001', at: 600, length: 1200 }); return true; });
  });
  await step('an AI assistant uses the library, once allowed', async () => {
    const old = assistant(binary, env);
    const hello = await old.ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Old client', version: '1' } });
    assert.equal(hello.result.serverInfo.name, 'yt-deepsearch');
    old.notify('notifications/initialized');
    const refused = await old.call('search_library', { query: 'line 18' });
    assert(!refused.ok && refused.text.includes('has not allowed'), refused.text);

    await app.click('Settings', 'nav');
    const tick = (label) => app.until(label, (l) => { const el = [...document.querySelectorAll('label')].find((x) => x.innerText.includes(l)); el?.querySelector('input').click(); return !!el; }, label);
    await tick('Let AI assistants read your library');
    await app.sees('Not connected');
    // The same session, without a restart.
    let found;
    for (let i = 0; i < 40 && !found?.ok; i++) { found = await old.call('search_library', { query: 'line 18' }); if (!found.ok) await new Promise((r) => setTimeout(r, 50)); }
    assert.match(found.text, /@ 1:30\] .* part \d+ by Channel/);
    assert.match(found.text, /watch\?v=vid\d+&t=90s/);
    await app.sees('Old client searched your library for “line 18”');

    // One click each, in a home folder of its own.
    await app.click('Connect Claude Code');
    await app.sees('sessions you start from now on');
    await app.click('Connect Claude Desktop');
    await app.sees('Quit Claude completely');
    const { command, args } = JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8')).mcpServers['yt-deepsearch'];
    assert.deepEqual(args, ['mcp']);
    assert.deepEqual(JSON.parse(readFileSync(desktop, 'utf8')), { preferences: { sidebar: true }, mcpServers: { 'yt-deepsearch': { command, args } } });
    // Started the way it was written down.
    const code = assistant(command, env);
    await code.ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '1' } });
    code.notify('notifications/initialized');
    await code.ask('tools/list');
    await app.sees('Connected, last seen just now');
    await code.close();
    await app.click('Disconnect Claude Desktop');
    await app.until('it can be connected again', () => !!document.querySelector('[aria-label="Connect Claude Desktop"]'));
    assert.deepEqual(JSON.parse(readFileSync(desktop, 'utf8')), { preferences: { sidebar: true }, mcpServers: {} });
    assert(!(await old.ask('tools/list')).result.tools.some((t) => t.name === 'add_video'));
    assert.equal(await old.close(), true, 'it ends when its input closes');
    assert.deepEqual(old.stray, []);

    await tick('Also let them find and add videos');
    await app.sees('never change or delete');
    // Since July 2026 there is no handshake: every request says who is asking.
    const meta = { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {}, 'io.modelcontextprotocol/clientInfo': { name: 'New client', version: '1' } };
    const modern = assistant(binary, env);
    const discovered = await modern.ask('server/discover', { _meta: meta });
    assert(discovered.result?.supportedVersions.includes('2026-07-28'), JSON.stringify(discovered));
    const tools = (await modern.ask('tools/list', { _meta: meta })).result.tools;
    assert.equal(tools.length, 12);
    const call = async (name, args) => { const r = await modern.call(name, args, { _meta: meta }); assert(r.ok, r.text); return r.text; };
    const project = (await call('list_projects', { query: 'alpha' })).split(' ')[0];
    assert.match(await call('search_youtube', { query: 'omega' }), /vid\d+ \| omega part 1/);
    assert.match(await call('add_video', { video: 'https://youtu.be/vid00000777', project_id: project }), /Added to the library.*Put in the project “alpha”/);
    assert.match(await call('read_transcript', { video: 'vid00000777', from: '1:30', to: '2:00' }), /\(1:30\) vid00000777 says line 18/);
    await call('save_document', { title: 'Notes by an assistant', markdown: 'Line 18 matters [1 @ 1:30].', videos: ['vid00000777'], project_id: project });
    assert.equal(await modern.close(), true);
    assert.deepEqual(modern.stray, []);

    await app.click('Projects', 'nav');
    await app.click('alpha', 'main ul.divide-y');
    await app.sees('Notes by an assistant');
    await app.click('Notes by an assistant');
    await app.click('Source 1 at 1:30');
    await app.sees('says line 18');
    await app.click('Close');
  });
  await step('usage matches what was billed', async () => {
    await app.click('Usage', 'nav');
    await app.sees('Every call');
    await app.click('Export CSV');
    await app.sees('exported');
    const [head, ...rows] = file('.csv').toString().split('\r\n');
    const at = head.split(',').indexOf('cost_usd');
    assert.equal(rows.length, router.billed.calls);
    assert.equal(rows.reduce((n, r) => n + Number(r.split(',')[at]), 0).toFixed(6), router.billed.total.toFixed(6));
  });
  await step('Claude Code answers instead of OpenRouter', async () => {
    const before = { ...router.billed };
    await app.click('Settings', 'nav');
    await app.until('it is ready', () => { const row = [...document.querySelectorAll('[role=radiogroup] label')].find((l) => /^Claude Code[\s\S]*Ready/.test(l.innerText)); row?.querySelector('input').click(); return !!row; });
    await app.sees('at your own risk');
    await app.click('Projects', 'nav');
    await app.click('alpha', 'main ul.divide-y');
    await app.click('Chat', '[role=tablist]');
    await app.fill('[aria-label="Your question"]', 'And what is second?');
    await app.submit('[aria-label="Your question"]');
    await app.until('its answer', () => document.body.innerText.includes('claude-stand-in') && document.querySelectorAll('[aria-label="Copy answer"]').length === 2);
    await app.click('Usage', 'nav');
    await app.sees('In your plan');
    assert.deepEqual({ ...router.billed }, before);
    await app.click('Settings', 'nav');
    await app.until('OpenRouter again', () => { const i = document.querySelector('[role=radiogroup] input'); i?.click(); return !!i?.checked; });
  });
  await step('backup, delete, restore', async () => {
    await app.click('Settings');
    await app.click('Save a backup');
    await app.sees('Backup saved');
    env.YDS_RESTORE_FILE = join(saves, readdirSync(saves).find((n) => n.endsWith('.zip')));
    assert(!file('.zip').includes('sk-or-test'), 'the key must not be in a backup');
    await app.click('Projects', 'nav');
    await app.pick('Options for alpha', 'Delete');
    await app.until('alpha is gone', () => !document.querySelector('[aria-label="Options for alpha"]'));
  });
  await clean();
  await app.close();

  await step('data survives a restart, and the backup brings the project back', async () => {
    env.YDS_OPENROUTER_KEY = 'sk-or-test';
    app = await launch(binary, env);
    await app.sees('What do you want to learn?');
    await watch();
    await app.click('Documents', 'nav');
    await app.sees('Findings');
    await app.click('Settings', 'nav');
    // Made by itself as the app started.
    const backups = () => readdirSync(join(dir, 'data', 'backups')).filter((n) => n.endsWith('.zip')).sort();
    await app.until('the backup of today', () => document.querySelectorAll('ul[aria-label="Automatic backups"] li').length === 1);
    assert.match(backups()[0], /^\d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.\d{3} daily\.zip$/);
    await app.click('Restore from a file');
    await app.click('Choose a file');
    await app.sees('Pick up where you left off');
    await app.click('Settings', 'nav');
    // What was there a moment ago was kept, and brings back the state without the project.
    assert.equal(backups().length, 2);
    await app.sees('before a restore');
    await app.click('Restore the backup of');
    await app.click('Restore', '[role=dialog]');
    await app.until('the project is gone again', () => document.body.innerText.includes('Pick up where you left off') && ![...document.querySelectorAll('main ul.divide-y a')].some((a) => a.innerText === 'alpha'));
    await app.click('Settings', 'nav');
    await app.click('Restore from a file');
    await app.click('Choose a file');
    await app.sees('Pick up where you left off');
    await app.click('alpha', 'main ul.divide-y');
    // It opens on what was written from it.
    await app.until('the documents tab', () => /^Documents/.test(document.querySelector('[role=tab][aria-selected=true]')?.innerText ?? ''));
    await app.click('Sources', '[role=tablist]');
    await app.sees('4 selected videos');
    await app.until('how far a video was watched', () => !!document.querySelector('[aria-label$=", watched up to 10:00"]'));
    await clean();
  });
  console.log('All native checks passed');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await app?.close();
  router.close();
  rmSync(dir, { recursive: true, force: true });
  // An assistant left open by a failed check would keep this running forever.
  process.exit();
}
