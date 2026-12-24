import { test as base, type Page } from '@playwright/test';

export interface Options {
  key?: boolean;
  setupDone?: boolean;
  settings?: Record<string, unknown>;
  /** Command name -> error it should answer with. */
  fail?: Record<string, { code: string; message: string }>;
  /** Feature name -> error for text_generate. */
  failFeature?: Record<string, { code: string; message: string }>;
  /** Milliseconds between streamed chunks. */
  pace?: number;
  /** The only feature `pace` slows down. */
  slow?: string;
  truncate?: string[];
  spent?: number;
  /** Videos have no captions until they are transcribed here. */
  noCaptions?: boolean;
  /** YouTube took the English of every video for Dutch. */
  misheard?: boolean;
  /** What YouTube says about every video: chapters, what is replayed. */
  details?: Record<string, unknown>;
  /** Backups the app made by itself. */
  backups?: Record<string, unknown>[];
  /** What a bookmark in the browser asked to open, before the app was there. */
  link?: string;
  /** Claude Code, Codex, Vibe and Antigravity: which are there, and signed in. */
  clis?: Record<string, { found: boolean; signedIn: boolean | null }>;
  /** Claude Desktop is on this computer. */
  desktop?: boolean;
  /** Every video, as its picture without sound. MP4 in base64. */
  picture?: string;
  /** Its picture has nothing worth reading. */
  nothingShown?: boolean;
  /** The app runs from a disk image. */
  temporary?: boolean;
  /** Notifications are shown, as if another app were in front. The user clicks them. */
  away?: boolean;
}

/** Runs inside the page. A small stand-in for the Rust core, kept across reloads in sessionStorage. */
function install(o: Options) {
  type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const fresh = {
    settings: { setupDone: o.setupDone ?? true, ...o.settings } as Row, key: o.key ?? true, projects: [] as Row[], messages: [] as Row[],
    contents: [] as Row[], searches: [] as string[], usage: [] as Row[], opened: [] as string[], files: [] as Row[], seq: 0, requests: [] as Row[],
    notesDir: null as string | null, notes: [] as Row[], copied: [] as Row[],
    kept: {} as Row, highlights: [] as Row[], follows: [] as Row[], local: [] as string[], shown: {} as Row, fetched: [] as string[],
    clis: o.clis ?? {} as Row,
    link: o.link ?? null as string | null,
    outside: 1, activity: [] as Row[], trash: [] as Row[], backups: o.backups ?? [] as Row[], restored: [] as string[],
    connections: [{ client: 'claude-code', found: true, setup: 'none', seen: null }, { client: 'claude-desktop', found: o.desktop ?? true, setup: 'none', seen: null }] as Row[], watched: {} as Row, notified: [] as Row[], searched: [] as Row[],
  };
  const stored = sessionStorage.getItem('fake');
  const db: typeof fresh = stored ? JSON.parse(stored) : fresh;
  const persist = () => sessionStorage.setItem('fake', JSON.stringify(db));
  const id = () => `id${++db.seq}`;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const fail = (code: string, message: string) => { throw { code, message }; };
  const find = (rows: Row[], i: string) => rows.find((r) => r.id === i) ?? fail('not_found', 'That item no longer exists.');

  const PIXEL = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#8d7bd8"/></svg>');
  const video = (n: number, topic: string): Row => ({
    id: `vid${String(n).padStart(8, '0')}`, title: `${topic} part ${n}`, description: `What ${topic} is about, part ${n}`, thumbnail: PIXEL,
    channelName: `Channel ${n % 5}`, channelId: `c${n % 5}`, duration: '20:00', viewCount: 1000 * n, publishedAt: Date.now() - n * 864e5, url: '',
  });
  const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9000, 7) * 100;
  const model = (mid: string, name: string, kind: string, extra: Row = {}) => ({ id: mid, name, kind, description: '', created: 1, context: 128000, promptPrice: 1e-7, completionPrice: 4e-7, aspectRatios: [], sees: kind === 'text' && mid !== 'acme/zeta-large', ...extra });
  const models = [
    model('mistralai/mistral-5-flash', 'Mistral 5 Flash', 'text'),
    model('deepseek/deepseek-v4.1-flash-1214', 'DeepSeek V4.1 Flash', 'text'),
    model('acme/zeta-large', 'Zeta Large', 'text', { created: 9 }),
    model('black-forest-labs/flux-3-image-klein', 'FLUX 3 Klein', 'image', { aspectRatios: ['1:1', '16:9'] }),
    model('acme/paint', 'Acme Paint', 'image'),
  ];
  const log = (feature: string, cost: number, status = 'ok', projectId: string | null = null, extra: Row = {}) =>
    db.usage.unshift({ id: id(), createdAt: Date.now(), kind: 'text', feature, model: db.settings.textModel ?? models[0].id, provider: 'Acme', projectId, projectName: null, generationId: 'gen-1', promptTokens: 1000, completionTokens: 200, reasoningTokens: 0, cachedTokens: 0, cost, durationMs: 1200, status, error: null, ...extra });
  if (!stored && o.spent) log('chat', o.spent);

  /** Moves `rows` out of the way, to be put back by `deleted_restore`. */
  const trash = (kind: string, title: string, rows: Row) => { const t = { id: id(), kind, title, deletedAt: Date.now(), rows }; db.trash.unshift(t); return t.id; };
  const answers: Record<string, (r: Row) => string> = {
    'search planning': () => JSON.stringify([{ query: 'sourdough starter', reason: 'How to begin' }, { query: 'sourdough baking', reason: 'The oven part' }]),
    'related searches': () => JSON.stringify([{ query: 'rye bread', reason: 'Another grain' }]),
    'video selection': (r) => {
      const ids = [...r.messages[0].content.matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
      return JSON.stringify(ids.map((v, i) => ({ videoId: v, relevanceScore: 90 - i, qualityScore: 80, reasoning: `Covers step ${i + 1}.`, isRecommended: i < 3 })));
    },
    'opening questions': () => JSON.stringify([{ question: 'How do I keep a starter alive?', category: 'practical' }]),
    chat: () => 'Feed it **daily** [1 @ 2:05]. Bake it hot [2 @ 10:00]. This one is invented [9 @ 1:00].',
    writing: () => '# Sourdough\n\nFeed the starter daily [1 @ 2:05][1 @ 15:30].\n\n| Step | Time |\n| --- | --- |\n| Feed | 1 day |\n\n![x](https://evil.example/leak.png)\n',
    'search terms': () => JSON.stringify([{ query: 'starter' }]),
    'library question': () => 'Feed it every day [1 @ 2:05].',
    'citation check': (r) => JSON.stringify([...r.messages[0].content.matchAll(/^#(\d+)\nClaim: (.*)\n((?:Passage \d.*\n?)+)/gm)].map((m) => {
      const passages = m[3].trim().split('\n').map(() => (m[2].includes('Bake') ? 'no' : 'yes'));
      return { i: +m[1], passages, missing: passages[0] === 'no' ? 'It is about feeding' : '' };
    })),
    'reading the screen': (r) => {
      const text = r.messages[0].content;
      return text.includes('worth opening') ? (o.nothingShown ? '[]' : '[{"n":2},{"n":3},{"n":3},{"n":99}]') : '[{"n":1,"shows":"def feed():\\n    return 1"},{"n":2,"shows":"Flour: 200 g"},{"n":99,"shows":"made up"}]';
    },
    'key moments': () => JSON.stringify([{ start: '2:05', end: '3:05', title: 'Feeding the starter' }, { start: '10:00', end: '11:00', title: 'Into the oven' }]),
    brief: () => '# Rye is back\n\nEveryone bakes rye now [1 @ 2:05].',
    'research planning': (r) => JSON.stringify(r.messages[0].content.includes('take a finished research report further') ? [{ query: 'stone house insulation', reason: 'What insulating first would save' }] : r.messages[0].content.includes('Found so far') ? [] : [{ query: 'heat pump', reason: 'The basics' }, { query: 'heat pump problems', reason: 'The critics' }]),
    'research reading': () => JSON.stringify([{ at: '2:05', point: 'It works at low temperature' }]),
    // The update cites the second of the new videos: the first keeps its number, the uncited one goes.
    'research report': (r) => r.messages[0].content.includes('You update a research report')
      ? '# It depends on the radiators\n\nLarge radiators help [1 @ 2:05].\n\nInsulating first halves the bill [3 @ 10:00].'
      : '# It depends on the radiators\n\nLarge radiators help [1 @ 2:05].',
    refining: () => '# Sourdough, shorter\n\nFeed daily [1 @ 2:05].',
    'passage edit': () => 'Feed the starter twice a day [1 @ 2:05].',
    converting: () => 'Your starter is hungry [2 @ 2:05].\n\n#sourdough',
    'image prompt': () => 'A loaf of bread on a wooden table, soft light.',
  };
  const stopped = new Set<string>();
  const matches = (f: Row) => db.usage.filter((u) => (!f.from || u.createdAt >= f.from) && (!f.model || u.model === f.model) && (!f.feature || u.feature === f.feature) && (!f.status || u.status === f.status) && (!f.projectId || u.projectId === f.projectId));
  const group = (rows: Row[], key: (u: Row) => string, label: (u: Row) => string | null = () => null) => {
    const m = new Map<string, Row>();
    for (const u of rows) {
      const b = m.get(key(u)) ?? { key: key(u), label: label(u), cost: 0, calls: 0, tokens: 0 };
      b.cost += u.cost; b.calls++; b.tokens += u.promptTokens + u.completionTokens;
      m.set(key(u), b);
    }
    return [...m.values()].sort((a, b) => b.cost - a.cost);
  };
  const projectName = (pid: string | null) => db.projects.find((p) => p.id === pid)?.name ?? null;
  const saved = (): Row[] => [...new Map(db.projects.flatMap((p) => p.videos.map((v: Row) => [v.id, v] as const))).values()] as Row[];
  const full = (c: Row) => ({ ...c, projectName: projectName(c.projectId) });

  const captions = (videoId: string): Row => {
    const shown = db.shown[videoId] ?? [];
    if (o.noCaptions && !db.local.includes(videoId) && shown.length) return { videoId, language: '', auto: false, local: false, video: null, segments: shown };
    const t = said(videoId);
    return { ...t, segments: [...t.segments, ...shown].sort((a, b) => a.start - b.start) };
  };
  const said = (videoId: string): Row => o.noCaptions && !db.local.includes(videoId) ? fail('no_captions', 'This video has no captions.') : ({ videoId, language: 'en', auto: true, local: db.local.includes(videoId), video: null, segments: Array.from({ length: 240 }, (_, i) => ({ text: i === 25 ? 'feed the starter every day' : `line ${i}`, start: i * 5, duration: 5 })) });
  const commands: Record<string, (a: Row) => unknown> = {
    settings_get: () => db.settings,
    settings_set: ({ settings }) => void (db.settings = settings),
    key_status: () => ({ present: db.key, hint: db.key ? 'abcd' : null }),
    key_set: ({ key }) => (key.startsWith('sk-or-') ? void (db.key = true) : fail('invalid_key', 'OpenRouter did not accept this key.')),
    key_remove: () => void (db.key = false),
    key_info: () => ({ usage: 1.5, limitRemaining: 8.5 }),
    cli_status: ({ tool }) => ['claude', 'codex', 'vibe', 'antigravity'].filter((t) => !tool || t === tool).map((t) => ({ tool: t, ...db.clis[t] ?? { found: false, signedIn: null } })),
    models_list: () => models,
    image_price: () => 0.009,
    text_generate: async ({ request, onDelta }) => {
      db.requests.push({ ...request, pictures: request.pictures?.length ?? 0 });
      const error = o.failFeature?.[request.feature];
      if (error) { log(request.feature, 0, 'error', request.projectId ?? null, { error: error.message }); throw error; }
      const text = answers[request.feature](request);
      let sent = '';
      let index = 0;
      for (const word of text.split(/(?<=\s)/)) {
        if (stopped.has(request.requestId)) break;
        await sleep(!o.slow || o.slow === request.feature ? o.pace ?? 1 : 1);
        sent += word;
        callbacks.get(Number(String(onDelta.toJSON()).split(':')[1]))?.({ index: index++, message: { type: 'text', text: word } });
      }
      const cancelled = stopped.has(request.requestId);
      const cli = ({ claude: ['Claude Code', 'claude-sonnet-5-6'], codex: ['Codex', 'codex'], vibe: ['Vibe', 'vibe'], antigravity: ['Antigravity', 'antigravity'] } as Row)[db.settings.provider];
      log(request.feature, cli ? 0 : 0.0012, cancelled ? 'stopped' : 'ok', request.projectId ?? null, cli && { provider: cli[0], model: cli[1] });
      return { text: sent, model: cli?.[1] ?? db.settings.textModel ?? models[0].id, cost: cli ? null : 0.0012, truncated: !!o.truncate?.includes(request.feature), cancelled };
    },
    text_stop: ({ requestId }) => void stopped.add(requestId),
    image_generate: async ({ contentId, prompt }) => {
      const img = { id: id(), contentId, file: 'x.png', prompt, model: models[3].id, createdAt: Date.now() };
      const c = find(db.contents, contentId);
      c.images.push(img); c.coverId ??= img.id;
      log('illustration', 0.009, 'ok', c.projectId, { kind: 'image' });
      return img;
    },
    projects_list: () => [...db.projects].sort((a, b) => b.openedAt - a.openedAt).map((p) => ({ ...p, messageCount: db.messages.filter((m) => m.projectId === p.id).length, contentCount: db.contents.filter((c) => c.projectId === p.id).length, cost: db.usage.filter((u) => u.projectId === p.id).reduce((n, u) => n + u.cost, 0) })),
    project_open: ({ id: i }) => find(db.projects, i),
    project_create: ({ name, topic, videos }) => {
      const now = Date.now();
      const p = { id: id(), name, topic, videos, icebreakers: [], createdAt: now, updatedAt: now, openedAt: now, contentCount: 0, messageCount: 0, cost: 0 };
      db.projects.push(p);
      return p;
    },
    project_update: ({ id: i, patch }) => void Object.assign(find(db.projects, i), patch),
    project_delete: ({ id: i, forget }) => {
      const back = forget || i === 'example' ? null : trash('project', find(db.projects, i).name, { projects: db.projects.filter((p) => p.id === i), messages: db.messages.filter((m) => m.projectId === i) });
      db.projects = db.projects.filter((p) => p.id !== i);
      db.messages = db.messages.filter((m) => m.projectId !== i);
      db.contents.forEach((c) => { if (c.projectId === i) c.projectId = null; });
      return back;
    },
    deleted_list: () => db.trash,
    deleted_restore: ({ id: i }) => {
      const { rows } = find(db.trash, i);
      db.projects.push(...rows.projects ?? []); db.messages.push(...rows.messages ?? []); db.contents.unshift(...rows.contents ?? []);
      for (const m of rows.images ?? []) find(db.contents, m.contentId).images.push(m);
      db.trash = db.trash.filter((t) => t.id !== i);
    },
    deleted_empty: () => void (db.trash = []),
    example_add: () => {
      if (!db.projects.some((p) => p.id === 'example')) {
        const videos = [video(1, 'NASA'), video(2, 'NASA')];
        const now = Date.now();
        const sources = videos.map((v) => ({ videoId: v.id, title: v.title, channelName: v.channelName, url: v.url, duration: v.duration }));
        db.projects.push({ id: 'example', name: 'Example', topic: 'Sun', videos, icebreakers: [], createdAt: now, updatedAt: now, openedAt: now, contentCount: 1, messageCount: 2, cost: 0 });
        db.messages.push({ id: id(), projectId: 'example', role: 'user', content: 'How does it survive?', sources: [], cost: null, model: null, createdAt: now }, { id: id(), projectId: 'example', role: 'assistant', content: 'With a heat shield made of carbon [1 @ 2:05].', sources, cost: null, model: 'm/one', createdAt: now });
        commands.content_create({ content: { projectId: 'example', typeId: 'comprehensive-report', title: 'Touching the Sun', topic: 'Sun', content: '# Touching the Sun\n\nIt was hot [1 @ 2:05].', sources } });
      }
      return 'example';
    },
    messages_list: ({ projectId }) => db.messages.filter((m) => m.projectId === projectId),
    message_add: ({ message }) => { const m = { ...message, id: id(), createdAt: Date.now() }; db.messages.push(m); return m; },
    messages_clear: ({ projectId }) => {
      const back = trash('chat', projectName(projectId) ?? '', { messages: db.messages.filter((m) => m.projectId === projectId) });
      db.messages = db.messages.filter((m) => m.projectId !== projectId);
      return back;
    },
    contents_list: ({ projectId }) => db.contents.filter((c) => !projectId || c.projectId === projectId).map(full),
    content_get: ({ id: i }) => full(find(db.contents, i)),
    content_create: ({ content }) => {
      const now = Date.now();
      const c = { ...content, id: id(), version: 1, coverId: null, createdAt: now, updatedAt: now, images: [], versions: [{ version: 1, note: '', content: content.content, createdAt: now }] };
      db.contents.unshift(c);
      return full(c);
    },
    content_save: ({ id: i, content, note, sources }) => {
      const c = find(db.contents, i);
      if (sources) c.sources = sources;
      c.version++; c.content = content; c.updatedAt = Date.now();
      c.versions.unshift({ version: c.version, note, content, createdAt: Date.now() });
      return full(c);
    },
    content_rename: ({ id: i, title }) => void (find(db.contents, i).title = title),
    content_delete: ({ id: i }) => { const c = find(db.contents, i); db.contents = db.contents.filter((x) => x !== c); return trash('document', c.title, { contents: [c] }); },
    image_set_cover: ({ contentId, imageId }) => void (find(db.contents, contentId).coverId = imageId),
    image_delete: ({ id: i }) => {
      const c = db.contents.find((x) => x.images.some((m: Row) => m.id === i))!;
      const back = trash('illustration', c.title, { images: c.images.filter((m: Row) => m.id === i) });
      c.images = c.images.filter((m: Row) => m.id !== i);
      if (c.coverId === i) c.coverId = c.images[0]?.id ?? null;
      return back;
    },
    image_export: ({ name }) => { db.files.push({ name: `${name}.png` }); return true; },
    searches_list: () => db.searches,
    searches_clear: () => void (db.searches = []),
    usage_log: ({ filter }) => { const rows = matches(filter); const at = filter.offset ?? 0; return { total: rows.length, rows: rows.slice(at, at + (filter.limit ?? 50)).map((u) => ({ ...u, projectName: projectName(u.projectId) })) }; },
    usage_summary: ({ filter }) => {
      const rows = matches(filter);
      const sum = (k: string) => rows.reduce((n, u) => n + u[k], 0);
      return { cost: sum('cost'), calls: rows.length, failed: rows.filter((u) => u.status === 'error').length, promptTokens: sum('promptTokens'), completionTokens: sum('completionTokens'),
        byDay: group(rows, (u) => new Date(u.createdAt).toLocaleDateString('sv')), byModel: group(rows, (u) => u.model), byFeature: group(rows, (u) => u.feature), byProject: group(rows, (u) => u.projectId ?? '', (u) => projectName(u.projectId)) };
    },
    youtube_search: ({ query, offset, remember, filters }) => {
      db.searched.push({ query, offset, ...filters });
      if (filters?.length === 'long') return offset ? [] : [{ ...video(hash(query) + 900, `${query} in depth`), duration: '1:10:00' }];
      if (remember) db.searches = [remember, ...db.searches.filter((q) => q !== remember)];
      return offset >= 24 ? [] : Array.from({ length: 12 }, (_, i) => video(hash(query) + offset + i + 1, query));
    },
    youtube_video: ({ input }) => (/[\w-]{11}/.test(input) ? video(42, 'Linked video') : fail('bad_link', 'That is not a YouTube video link or id.')),
    youtube_transcript: ({ videoId, fresh }) => {
      if (fresh) db.local = db.local.filter((v) => v !== videoId);
      const local = db.local.includes(videoId);
      if (!o.misheard) return captions(videoId);
      return { ...captions(videoId), language: local ? 'en' : 'nl', video: { ...video(1, 'How to feed a sourdough starter'), description: 'This is what you have to do, and how to know that it is ready for the oven. We bake with it.' } };
    },
    youtube_details: ({ videoId }) => o.details ? { ...video(+videoId.slice(3), 'Video'), ...o.details } : fail('network', 'Offline.'),
    library_videos: () => saved(),
    watched_list: () => db.watched,
    watched_set: ({ videoId, at, length }) => void (db.watched[videoId] = { at, length }),
    notify_allow: () => {},
    notify: ({ title, body }) => { if (o.away) db.notified.push({ title, body }); return !!o.away; },
    youtube_list: ({ input }) => (input.includes('empty') ? fail('not_found', 'This list is private or empty.') : { title: 'Bread school', total: 340, videos: Array.from({ length: 60 }, (_, i) => video(i + 1, 'lesson')) }),
    speech_ready: () => false,
    speech_transcribe: async ({ videoId, requestId, onProgress }) => {
      const tell = callbacks.get(Number(String(onProgress.toJSON()).split(':')[1]));
      for (const [index, message] of [{ stage: 'model', percent: 40 }, { stage: 'speech', percent: 70 }].entries()) {
        tell?.({ index, message });
        await sleep((o.pace ?? 1) * 10);
        if (stopped.has(requestId)) fail('stopped', 'Stopped.');
      }
      db.local.push(videoId);
      return commands.youtube_transcript({ videoId });
    },
    screen_video: async ({ size, requestId }) => {
      db.fetched.push(size);
      await sleep((o.pace ?? 1) * 10);
      if (stopped.has(requestId)) fail('stopped', 'Stopped.');
      return Uint8Array.from(atob(o.picture ?? ''), (c) => c.charCodeAt(0)).buffer;
    },
    screen_save: ({ videoId, shown }) => void (db.shown[videoId] = shown),
    library_size: () => saved().length,
    library_search: ({ query, videos }) => (/feed|starter/i.test(query) ? saved().filter((v) => !videos || videos.includes(v.id)).map((v) => ({ videoId: v.id, start: 125, text: 'please \u0002feed\u0003 the starter every day', video: v })) : []),
    highlights_list: ({ videoId }) => db.highlights.filter((h) => !videoId || h.videoId === videoId),
    highlight_add: ({ videoId, start, text }) => {
      const h = { id: id(), videoId, start, text, note: '', createdAt: Date.now(), video: saved().find((v) => v.id === videoId) ?? video(+videoId.slice(3), 'Video') };
      db.highlights.unshift(h);
      return h;
    },
    highlight_note: ({ id: i, note }) => void (find(db.highlights, i).note = note),
    highlight_delete: ({ id: i }) => void (db.highlights = db.highlights.filter((h) => h.id !== i)),
    kept_get: ({ keys }) => Object.fromEntries(keys.filter((k: string) => k in db.kept).map((k: string) => [k, db.kept[k]])),
    kept_set: ({ entries }) => void Object.assign(db.kept, entries),
    follows_list: () => db.follows,
    follow_add: ({ input }) => {
      if (input.includes('nope')) fail('bad_link', 'That is not a YouTube channel link.');
      const channel = input.startsWith('@');
      db.follows.push({ id: id(), kind: channel ? 'channel' : 'topic', name: input, source: input, createdAt: Date.now(), checkedAt: Date.now(), error: null, videos: [1, 2, 3].map((n) => ({ ...video(hash(input) + n, input), isNew: n < 3 })) });
    },
    follow_check: ({ id: i }) => {
      const f = find(db.follows, i);
      f.checkedAt = Date.now();
      f.videos.unshift({ ...video(hash(f.name) + 50 + f.videos.length, f.name), publishedAt: Date.now(), isNew: true });
      return 1;
    },
    follow_seen: ({ videoIds }) => db.follows.forEach((f) => f.videos.forEach((v: Row) => { if (videoIds.includes(v.id)) v.isNew = false; })),
    follow_remove: ({ id: i }) => void (db.follows = db.follows.filter((f) => f.id !== i)),
    link_take: () => { const { link } = db; db.link = null; return link; },
    bookmark_open: () => { db.opened.push('bookmark'); return ''; },
    player_url: () => 'http://127.0.0.1:4173/player',
    youtube_suggest: ({ query }) => [`${query} for beginners`, `${query} tips`],
    ytdlp_version: () => '2026.12.12',
    ytdlp_update: () => '2026.12.12',
    assistant_launch: () => ({ command: "/Applications/YT DeepSearch.app/Contents/MacOS/yt-deepsearch", lasting: !o.temporary }),
    assistant_log: ({ limit }) => db.activity.slice(0, limit),
    assistant_connections: () => db.connections,
    assistant_connect: ({ client, on }) => { const c = db.connections.find((x) => x.client === client)!; c.setup = on ? 'added' : 'none'; c.seen = null; },
    outside_changes: () => db.outside,
    'plugin:app|version': () => '1.2.3',
    licenses_open: () => void db.opened.push('LICENSES.txt'),
    save_file: ({ name, base64 }) => { db.files.push({ name, text: atob(base64) }); return true; },
    image_data: () => 'data:image/png;base64,iVBORw0KGgo=',
    notes_dir: () => db.notesDir,
    notes_choose: () => (db.notesDir = '/Users/me/Vault'),
    notes_save: ({ notes }) => {
      if (!db.notesDir) fail('no_folder', 'Choose a notes folder first.');
      return notes.map((n: Row) => { db.notes = [...db.notes.filter((x) => x.key !== n.key), n]; return { name: `${n.title}.md`, beside: false }; });
    },
    notes_show: ({ key }) => void db.opened.push(key),
    print_page: () => void db.files.push({ name: 'print' }),
    backup_create: ({ name }) => { db.files.push({ name }); return true; },
    backup_restore: () => true,
    backups_list: () => ({ saved: db.backups, error: null }),
    backup_restore_saved: ({ name }) => void db.restored.push(name),
    // Events: the test sends them with `emit`.
    'plugin:event|listen': ({ event, handler }) => { listeners.push({ event, handler }); return listeners.length; },
    'plugin:event|unlisten': () => {},
    'plugin:opener|open_url': ({ url }) => void db.opened.push(url),
  };

  // Tests may not read the real clipboard in every engine.
  Object.defineProperty(navigator, 'clipboard', { value: {
    writeText: async (text: string) => { db.copied.push({ text }); persist(); },
    write: async ([item]: ClipboardItem[]) => { db.copied.push({ html: await (await item.getType('text/html')).text(), text: await (await item.getType('text/plain')).text() }); persist(); },
  } });

  const listeners: Row[] = [];
  const callbacks = new Map<number, (m: unknown) => void>();
  let next = 1;
  Object.assign(window, {
    fake: db,
    // Returns how many listened: the page may still be starting.
    emit: (event: string, payload: unknown) => {
      const to = listeners.filter((l) => l.event === event);
      to.forEach((l) => callbacks.get(l.handler)?.({ event, id: 1, payload }));
      return to.length;
    },
    __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => {} },
    __TAURI_INTERNALS__: {
      transformCallback: (cb: (m: unknown) => void) => { callbacks.set(next, cb); return next++; },
      unregisterCallback: (n: number) => callbacks.delete(n),
      convertFileSrc: () => PIXEL,
      invoke: async (command: string, args: Row = {}) => {
        await sleep(1);
        const error = o.fail?.[command];
        if (error) throw error;
        if (!commands[command]) throw { code: 'missing', message: `The fake has no ${command}` };
        const out = await commands[command](args);
        persist();
        return out === undefined ? null : structuredClone(out);
      },
    },
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const state = (page: Page): Promise<any> => page.evaluate(() => (window as any).fake);

export const YOUTUBE_API = 'https://www.youtube.com/iframe_api';
/** A stand-in for YouTube's player script: says what it plays, one second in, or fails with `error`. */
export const youtube = (error?: number) => `
  window.YT = { Player: class {
    constructor(id, o) {
      this.box = document.getElementById(id); this.id = o.videoId; this.seekTo(o.playerVars.start);
      setTimeout(() => ${error ? `o.events.onError({ data: ${error} })` : 'o.events.onReady()'});
    }
    state = 1;
    seekTo(at) { this.at = at; this.show(); }
    show() { this.box.textContent = (this.state === 1 ? 'playing ' : 'paused ') + this.id + ' at ' + this.at; }
    getCurrentTime() { return this.at + 1; }
    getPlayerState() { return this.state; }
    playVideo() { this.state = 1; this.show(); }
    pauseVideo() { this.state = 2; this.show(); }
  } };
  onYouTubeIframeAPIReady();`;

/** Opens the app, and fails the test on any uncaught error or unexpected console error. */
export const test = base.extend<{ launch: (o?: Options, path?: string) => Promise<void> }>({
  launch: async ({ page }, run) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && m.location().url !== YOUTUBE_API && problems.push(m.text()));
    await run(async (o = {}, path = '/') => {
      await page.route(YOUTUBE_API, (r) => r.fulfill({ contentType: 'text/javascript', body: youtube() }));
      await page.addInitScript(install, o);
      await page.goto(path);
    });
    base.expect(problems).toEqual([]);
  },
});
export { expect } from '@playwright/test';

/** Search for sourdough and wait until AI has picked three videos. */
export async function searched(page: Page) {
  await page.getByRole('combobox', { name: 'Topic or YouTube link' }).fill('sourdough');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await base.expect(page.getByRole('heading', { name: '3 selected videos' })).toBeVisible();
  await base.expect(page.getByRole('button', { name: 'Watch with transcript' })).toHaveCount(3);
}
