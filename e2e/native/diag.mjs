import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { launch, sleep } from './app.mjs';
const app = await launch(join(import.meta.dirname, '../../src-tauri/target/debug', process.platform === 'win32' ? 'yt-deepsearch.exe' : 'yt-deepsearch'), { YDS_DATA_DIR: mkdtempSync(join(tmpdir(), 'diag-')), YDS_SAVE_DIR: mkdtempSync(join(tmpdir(), 'save-')) });
const report = async (name) => console.log(name, await app.run(() => JSON.stringify({ at: location.href, hidden: document.hidden, focus: document.hasFocus(), h1: document.querySelector('h1')?.innerText, open: !!document.querySelector('[role=dialog],[role=menu]'), body: getComputedStyle(document.body).pointerEvents, log: window.log?.splice(0) })).catch((e) => e.message));
const go = async (what, scope, name) => { await app.click(what, scope).catch((e) => console.log('NO', what, e.message.slice(0, 80))); for (const t of [300, 1500, 4000]) { await sleep(t); await report(`${name ?? what} +${t}`); } };
try {
  await app.sees('The answer is somewhere in 30 videos');
  await app.run(() => { window.log = []; const f = window.fetch; window.fetch = async (...a) => { const u = String(a[0]?.url ?? a[0]); const t = performance.now(); try { const r = await f(...a); if (!u.includes('ipc')) window.log.push(`${r.status} ${r.headers.get('content-type')} ${u.slice(-70)} ${Math.round(performance.now() - t)}ms`); return r; } catch (e) { window.log.push(`FAILED ${u.slice(-70)} ${e}`); throw e; } };
    const e = console.error; console.error = (...a) => { window.log.push('console ' + a.map(String).join(' ').slice(0, 300)); e(...a); }; addEventListener('error', (x) => window.log.push('error ' + x.message)); addEventListener('unhandledrejection', (x) => window.log.push('rejected ' + x.reason)); return true; });
  await go('Look around an example');
  for (const p of ['Projects', 'Documents', 'Following', 'Projects', 'Home']) await go(p, 'nav');
  await app.click('Projects', 'nav'); await go('Example', 'main'); await go('Documents', '[role=tablist]'); await go('What Touching the Sun', 'main'); await go('Projects', 'nav', 'Projects from a document');
  await app.run(() => { history.back(); return true; }); await sleep(1500); await report('back');
  await go('Export'); await go('Web page', 'body'); await go('Projects', 'nav', 'Projects after an export');
} catch (e) { console.log(String(e).slice(0, 1500)); }
await app.close(); process.exit();
