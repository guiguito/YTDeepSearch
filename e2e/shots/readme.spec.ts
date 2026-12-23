import type { Page } from '@playwright/test';
import { test, YOUTUBE_API } from '../ui/fake';

const HOUSE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><rect width="160" height="90" fill="#9fc2dc"/><rect y="70" width="160" height="20" fill="#fff"/><path d="M40 40 76 14l36 26z" fill="#5a2d25"/><path d="M48 40h56v30H48z" fill="#c76f4a"/><path d="M54 46h11v11H54zM88 46h11v11H88z" fill="#fde7a6"/><path d="M70 52h13v18H70z" fill="#5a2d25"/><rect x="114" y="54" width="30" height="20" rx="1.5" fill="#e8ebee"/><circle cx="125" cy="64" r="7" fill="#7d8991"/><circle cx="125" cy="64" r="2" fill="#e8ebee"/><g fill="#fff"><circle cx="20" cy="20" r="1.6"/><circle cx="120" cy="18" r="1.6"/><circle cx="34" cy="44" r="1.6"/><circle cx="140" cy="38" r="1.6"/></g></svg>';
/** What the third video has on screen while its maker talks about something else. */
const MONTHS: [string, number, number][] = [['Oct', 64, 81], ['Nov', 98, 117], ['Dec', 131, 142], ['Jan', 158, 149], ['Feb', 127, 138], ['Mar', 89, 109]];
const CHART = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="100%" height="100%" font-family="system-ui"><rect width="320" height="180" fill="#f7f4ec"/><text x="24" y="28" font-size="13" font-weight="700" fill="#2b2a33">Heating cost per month, in euros</text><rect x="196" y="38" width="8" height="8" fill="#e06b3c"/><text x="208" y="45.5" font-size="8" fill="#2b2a33">Heat pump</text><rect x="252" y="38" width="8" height="8" fill="#8a93a3"/><text x="264" y="45.5" font-size="8" fill="#2b2a33">Gas</text>${MONTHS.map(([m, a, b], i) => `<rect x="${28 + i * 46}" y="${156 - a * 0.6}" width="16" height="${a * 0.6}" fill="#e06b3c"/><rect x="${46 + i * 46}" y="${156 - b * 0.6}" width="16" height="${b * 0.6}" fill="#8a93a3"/><text x="${36 + i * 46}" y="${152 - a * 0.6}" font-size="7" text-anchor="middle" fill="#2b2a33">${a}</text><text x="${54 + i * 46}" y="${152 - b * 0.6}" font-size="7" text-anchor="middle" fill="#2b2a33">${b}</text><text x="${45 + i * 46}" y="168" font-size="8" text-anchor="middle" fill="#2b2a33">${m}</text>`).join('')}</svg>`;
const SAID: [number, string][] = [[540, 'So this is the slide everybody asks me for.'], [545, 'You can pause here and look at the numbers.'], [552, 'January is the one that hurts, as you can see.'], [558, 'But look at the months on either side of it.'], [565, 'That is where it pays for itself.'], [571, 'Now, my tariff is not your tariff.'], [578, 'So here is how to do the sum for your own house.']];
const SHOWN = `Chart: Heating cost per month, in euros\nHeat pump / Gas\n${MONTHS.map(([m, a, b]) => `${m}: ${a} / ${b}`).join('\n')}`;
const QUESTION = 'Is a heat pump worth it in an old house?';
const ANSWER = `Yes, an old house can be heated well by a heat pump, if the **radiators** and the **sizing** are right.

- **It copes with cold.** One 1930s house stayed at 20 °C with −5 °C outside, without its old boiler [1 @ 4:12].
- **Start with the smallest radiators.** Replacing two of them allowed water at 45 °C, where the pump is efficient [2 @ 2:11].
- **The yearly bill was lower,** although January cost more than gas [3 @ 9:04].

The strongest counterexample is a pump sized for the wrong house. It switched on and off all day and the bill rose [4 @ 6:17]. Installers always check this before quoting [4 @ 6:17].

Before spending on walls, seal the loft hatch and the floors [5 @ 11:30].
`;
const POST = `We heated a 1930s house with a heat pump for a full winter.

Minus five outside, twenty inside. The surprise? It was never about the pump. It was about two small radiators.

#heatpump #oldhouse #renovation`;
const STEPS = `Do these in order. Each one takes an afternoon, and the first is free.

Lower the boiler to 45 °C on a cold day and see which rooms stay warm [2 @ 2:11]. The rooms that do not are the ones that need a larger radiator [2 @ 5:40].

Seal the loft hatch before anything else [5 @ 11:30].`;
const HUES = [205, 24, 262, 150, 340];

function data({ HOUSE, ANSWER, POST, STEPS, QUESTION, HUES, SAID, SHOWN }: { [K in "HOUSE" | "ANSWER" | "POST" | "STEPS" | "QUESTION" | "SHOWN"]: string } & { HUES: number[]; SAID: [number, string][] }) {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const w = window as any;
  const db = w.fake;
  const svg = (s: string) => 'data:image/svg+xml,' + encodeURIComponent(s);
  const art = (h: number) => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" width="160" height="90"><rect width="160" height="90" fill="hsl(${h} 45% 78%)"/><path d="M0 90 50 40l30 26 26-20 54 44z" fill="hsl(${h} 40% 42%)"/><circle cx="118" cy="26" r="10" fill="hsl(${h} 70% 92%)"/></svg>`);
  const videos = [['One winter with a heat pump in a 1930s house', 'Old Walls', '18:42'], ['Your radiators matter more than the heat pump', 'The Plumbing Notebook', '12:05'], ['The real running cost, month by month', 'Warm House Lab', '21:30'], ['Three reasons we took ours out', 'Honest Retrofit', '14:18'], ['Insulate first? We tested both orders', 'Warm House Lab', '16:50']]
    .map(([title, channelName, duration], i) => ({ id: `vid0000000${i + 1}`, title, channelName, duration, channelId: channelName, description: '', url: '', viewCount: [412_000, 98_000, 187_000, 1_240_000, 64_000][i], publishedAt: Date.UTC(...([[2026, 4, 27], [2024, 9, 3], [2026, 2, 14], [2023, 1, 8], [2025, 10, 19]] as [number, number, number][])[i], 12), thumbnail: i ? art(HUES[i]) : svg(HOUSE) }));
  // One more there, which nothing cites: the overview points at it.
  const overview = location.search.includes('overview');
  if (overview) videos.push({ ...videos[4], id: 'vid00000006', title: 'What my installer told me about noise', channelName: 'The Plumbing Notebook', duration: '9:52', viewCount: 31_000, publishedAt: Date.UTC(2026, 9, 5, 12), thumbnail: art(60) });
  const invoke = w.__TAURI_INTERNALS__.invoke;
  let read = 0;
  w.__TAURI_INTERNALS__.convertFileSrc = () => svg(HOUSE);
  w.__TAURI_INTERNALS__.invoke = async (command: string, args: any) => {
    const say = (value: unknown, cost: number) => { db.usage.unshift({ ...db.usage[0], id: `r${db.seq++}`, cost, createdAt: Date.now() }); return { text: JSON.stringify(value), model: 'm', cost, truncated: false, cancelled: false }; };
    if (command === 'youtube_search') return args.query.includes('noise') ? videos.slice(3) : videos.slice(0, 3);
    if (command === 'library_search') return [];
    if (command === 'youtube_transcript') {
      const t = await invoke(command, args);
      const lines = SAID.map(([start, text]) => ({ start, text, duration: 6 }));
      // Enough words for the overview, which counts them.
      const n = +args.videoId.slice(-1);
      const talk = [{ start: 0, duration: 500, text: 'word '.repeat([0, 2710, 1840, 2712, 2230, 2480, 1015][n]) }];
      return { ...t, video: videos[n - 1], segments: n === 3 && !overview ? [...lines.slice(0, 2), { start: 549, duration: 0, shown: true, text: `[On screen: ${SHOWN}]` }, ...lines.slice(2)] : [...talk, ...t.segments] };
    }
    if (command !== 'text_generate') return invoke(command, args);
    const prompt = args.request.messages[0].content;
    switch (args.request.feature) {
      case 'research planning': return prompt.includes('Found so far')
        ? say([{ query: 'heat pump noise complaints', reason: 'Nothing on noise yet' }], 0.0011)
        : say([{ query: 'heat pump old house winter', reason: 'Results over a full winter' }, { query: 'heat pump removed regret', reason: 'People who changed their mind' }, { query: 'heat pump running cost', reason: 'Bills, not promises' }], 0.0009);
      case 'research reading': return ++read === 5 ? new Promise(() => {}) : say(['1:00', '2:00', '3:00'].map((at) => ({ at, point: 'x' })), 0.0015);
      case 'key moments': return say([['0:00', '0:40', 'Twenty degrees inside, minus five outside'], ['4:08', '5:30', 'Why the water runs at 45 degrees'], ['9:20', '10:40', 'The two radiators that had to go'], ['15:04', '16:30', 'A full winter of bills']].map(([start, end, title]) => ({ start, end, title })), 0.001);
      // The stand-in doubts whatever mentions baking.
      case 'citation check': return invoke(command, { ...args, request: { ...args.request, messages: [{ role: 'user', content: prompt.replace('Installers', 'Bake') }] } });
      default: return invoke(command, args);
    }
  };
  if (db.projects.length) return;
  const now = Date.now();
  const sources = videos.map((v) => ({ videoId: v.id, title: v.title, channelName: v.channelName, url: '', duration: v.duration }));
  const doc = (id: string, projectId: string | null, typeId: string, title: string, content: string, hours: number, cover = false) => ({ id, projectId, typeId, title, topic: title, content, sources, version: 1, coverId: cover ? 'i' : null, createdAt: now - hours * 36e5, updatedAt: now - hours * 36e5, images: cover ? [{ id: 'i', contentId: id, file: 'x', prompt: '', model: 'm', createdAt: now }] : [], versions: [{ version: 1, note: '', content, createdAt: now }] });
  db.projects = [{ id: 'p', name: 'Heat pump in an old house', topic: QUESTION, videos, icebreakers: [], createdAt: now, updatedAt: now, openedAt: now, contentCount: 0, messageCount: 0, cost: 0 }];
  db.contents = [doc('report', 'p', 'comprehensive-report', 'It works in old houses, if the radiators do', ANSWER, 1), doc('post', 'p', 'instagram-caption', 'Twenty degrees inside, minus five outside', POST, 3, true), doc('steps', 'p', 'tutorial', 'Get an old house ready for a heat pump', STEPS, 26), doc('answer', null, 'library-answer', QUESTION, ANSWER, 0)];
  const kinds: [string, string, number][] = [['illustration', 'black-forest-labs/flux-3-image-klein', 0.024], ['research reading', 'mistralai/mistral-5-flash', 0.011], ['writing', 'mistralai/mistral-5-flash', 0.007], ['video selection', 'deepseek/deepseek-v4.1-flash-1214', 0.004], ['chat', 'mistralai/mistral-5-flash', 0.0025], ['library question', 'deepseek/deepseek-v4.1-flash-1214', 0.002]];
  db.usage = Array.from({ length: 84 }, (_, i) => {
    const [feature, model, cost] = kinds[(i * 7 + (i >> 3)) % kinds.length];
    return { id: `u${i}`, createdAt: now - ((i * 13) % 29) * 864e5 - 36e5, kind: feature === 'illustration' ? 'image' : 'text', feature, model, provider: 'Acme', projectId: 'p', projectName: null, generationId: null, promptTokens: 6400, completionTokens: 610, reasoningTokens: 0, cachedTokens: 0, cost: cost * (0.6 + (i % 5) / 5), durationMs: 1200, status: 'ok', error: null };
  });
  sessionStorage.setItem('fake', JSON.stringify(db));
}

const details = {
  title: 'One winter with a heat pump in a 1930s house', duration: '18:42', channelName: 'Old Walls', subscriberCount: 236_000, likeCount: 18_400, viewCount: 412_000, publishedAt: Date.UTC(2026, 4, 27, 12),
  chapters: [[0, 'The house'], [190, 'How it is set up'], [410, 'Radiators'], [560, 'What we changed'], [800, 'Noise'], [904, 'The bills']].map(([start, title]) => ({ start, title })),
  replayed: Array.from({ length: 100 }, (_, i) => (i === 0 ? 1 : 0.12 + 0.8 * Math.exp(-((i - 26) ** 2) / 40) + 0.5 * Math.exp(-((i - 53) ** 2) / 50) + 0.65 * Math.exp(-((i - 84) ** 2) / 40))),
};

for (const theme of ['light', 'dark'] as const) {
  const shot = async (page: Page, name: string) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: `docs/images/${name}-${theme}.png` });
  };
  const start = async (page: Page, launch: (o?: object, path?: string) => Promise<void>, picture = HOUSE, about = details) => {
    await launch({ settings: { theme }, details: about });
    await page.addInitScript(data, { HOUSE, ANSWER, POST, STEPS, QUESTION, HUES, SAID, SHOWN });
    await page.route(YOUTUBE_API, (r) => r.fulfill({ contentType: 'text/javascript', body: `window.YT = { Player: class { constructor(id, o) { document.getElementById(id).outerHTML = ${JSON.stringify(picture)}; setTimeout(() => o.events.onReady()); } seekTo() {} getCurrentTime() { return ${picture === HOUSE ? 0 : 549}; } getPlayerState() { return 1; } playVideo() {} pauseVideo() {} } }; onYouTubeIframeAPIReady();` }));
  };

  test(`ask, ${theme}`, async ({ page, launch }) => {
    await start(page, launch);
    await page.goto('/ask?doc=answer');
    await page.getByRole('button', { name: 'Check citations' }).click();
    await page.getByText('1 of 6 citations may not hold up').waitFor();
    await page.mouse.move(0, 0);
    await shot(page, 'ask');
  });
  test(`documents, ${theme}`, async ({ page, launch }) => {
    await start(page, launch);
    await page.goto('/workspace?project=p');
    await page.getByRole('heading', { name: 'Earlier' }).waitFor();
    await shot(page, 'documents');
  });
  test(`usage, ${theme}`, async ({ page, launch }) => {
    await start(page, launch);
    await page.goto('/usage');
    await page.getByText('By feature').waitFor();
    await shot(page, 'usage');
  });
  test(`watch, ${theme}`, async ({ page, launch }) => {
    await start(page, launch);
    await page.goto('/workspace?project=p&tab=sources');
    await page.getByRole('button', { name: 'Watch with transcript' }).first().click();
    await page.getByRole('button', { name: 'Find the key moments' }).click();
    await page.getByText('A full winter of bills').waitFor();
    await shot(page, 'watch');
  });
  test(`screen, ${theme}`, async ({ page, launch }) => {
    await start(page, launch, CHART, { ...details, title: 'The real running cost, month by month', channelName: 'Warm House Lab', duration: '21:30', subscriberCount: 51_000, likeCount: 7300, viewCount: 187_000, publishedAt: Date.UTC(2026, 2, 14, 12), chapters: [], replayed: [] });
    await page.goto('/workspace?project=p&tab=sources');
    await page.getByRole('button', { name: 'Watch with transcript' }).nth(2).click();
    await page.getByText('Heat pump / Gas').waitFor();
    await shot(page, 'screen');
  });
  test(`overview, ${theme}`, async ({ page, launch }) => {
    await start(page, launch);
    await page.goto('/workspace?project=p&tab=overview');
    await page.getByRole('heading', { name: 'Every video' }).waitFor();
    await page.getByText('Still reading').waitFor({ state: 'detached' });
    await shot(page, 'overview');
  });
  test(`research, ${theme}`, async ({ page, launch }) => {
    await start(page, launch);
    await page.goto('/research');
    await page.getByLabel('Your question').fill(QUESTION);
    await page.getByRole('button', { name: 'Start research' }).click();
    await page.getByText('4 of 5 videos useful so far').waitFor();
    await shot(page, 'research');
  });
}
