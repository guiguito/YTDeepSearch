// The only file that talks to the Rust core.
import { Channel, convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type {
  Activity, Backups, CliStatus, CliTool, Connection, Content, Deleted, Filters, Follow, Highlight, Hit, Illustration, KeyInfo, KeyStatus, Message, Model, NewContent, Project, SelectedVideo, Icebreaker, Source,
  Settings, SpeechProgress, TextResult, Segment, Transcript, Usage, UsageFilter, UsageSummary, Video, VideoList, Watched,
} from '@/types';

export class BackendError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (e) {
    const { code, message } = (e ?? {}) as { code?: string; message?: string };
    throw new BackendError(code ?? 'unknown', message ?? String(e));
  }
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const errorCode = (e: unknown) => (e instanceof BackendError ? e.code : 'unknown');

export interface TextRequest {
  feature: string;
  projectId?: string | null;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  temperature?: number;
  maxTokens: number;
  reasoningEffort?: 'low' | 'medium' | 'high';
  /** JPEG in base64, for the last message, which calls them picture 1, 2 and so on. */
  pictures?: string[];
}

/** One Markdown file. Saving under the same key again updates it, unless the user changed it. */
export interface Note { key: string; title: string; text: string }

export interface TextOptions {
  /** Called with everything written so far. */
  onText?: (soFar: string) => void;
  signal?: AbortSignal;
}

type Delta = { type: 'text'; text: string } | { type: 'thinking' };

export const backend = {
  settings: () => call<Settings>('settings_get'),
  saveSettings: (settings: Settings) => call<void>('settings_set', { settings }),

  keyStatus: () => call<KeyStatus>('key_status'),
  setKey: (key: string) => call<KeyInfo>('key_set', { key }),
  removeKey: () => call<void>('key_remove'),
  keyInfo: () => call<KeyInfo>('key_info'),

  /** Whether the command-line tools are there and signed in. */
  cliStatus: (tool?: CliTool) => call<CliStatus[]>('cli_status', { tool }),

  models: (refresh = false) => call<Model[]>('models_list', { refresh }),
  imagePrice: (model: string) => call<number | null>('image_price', { model }),

  async generate(request: TextRequest, { onText, signal }: TextOptions = {}): Promise<TextResult> {
    const requestId = crypto.randomUUID();
    const onDelta = new Channel<Delta>();
    let soFar = '';
    onDelta.onmessage = (d) => {
      if (d.type !== 'text') return;
      soFar += d.text;
      onText?.(soFar);
    };
    const stop = () => void call('text_stop', { requestId });
    signal?.addEventListener('abort', stop);
    try {
      return await call<TextResult>('text_generate', { request: { ...request, requestId }, onDelta });
    } finally {
      signal?.removeEventListener('abort', stop);
    }
  },
  generateImage: (contentId: string, prompt: string, aspect?: string) =>
    call<Illustration>('image_generate', { contentId, prompt, aspect }),

  projects: () => call<Project[]>('projects_list'),
  openProject: (id: string) => call<Project>('project_open', { id }),
  createProject: (name: string, topic: string, videos: SelectedVideo[]) =>
    call<Project>('project_create', { name, topic, videos }),
  updateProject: (id: string, patch: { name?: string; videos?: SelectedVideo[]; icebreakers?: Icebreaker[] }) =>
    call<void>('project_update', { id, patch }),
  /** Returns the id to bring it back with, like the other deletions. None for the example, or with `forget`. */
  deleteProject: (id: string, forget = false) => call<string | null>('project_delete', { id, forget }),

  /** A finished project that needs no key. Returns its id, and adds it first if needed. */
  addExample: () => call<string>('example_add'),

  messages: (projectId: string) => call<Message[]>('messages_list', { projectId }),
  addMessage: (message: Omit<Message, 'id' | 'createdAt'>) => call<Message>('message_add', { message }),
  clearMessages: (projectId: string) => call<string>('messages_clear', { projectId }),

  contents: (projectId?: string) => call<Content[]>('contents_list', { projectId }),
  content: (id: string) => call<Content>('content_get', { id }),
  createContent: (content: NewContent) => call<Content>('content_create', { content }),
  /** A new version. `sources`: when it cites more than the one before. */
  saveContent: (id: string, content: string, note: string, sources?: Source[]) => call<Content>('content_save', { id, content, note, sources }),
  renameContent: (id: string, title: string) => call<void>('content_rename', { id, title }),
  deleteContent: (id: string) => call<string>('content_delete', { id }),
  deleted: () => call<Deleted[]>('deleted_list'),
  bringBack: (id: string) => call<void>('deleted_restore', { id }),
  emptyDeleted: () => call<void>('deleted_empty'),
  setCover: (contentId: string, imageId: string) => call<void>('image_set_cover', { contentId, imageId }),
  deleteImage: (id: string) => call<string>('image_delete', { id }),
  exportImage: (id: string, name: string) => call<boolean>('image_export', { id, name }),
  imageUrl: (image: Illustration) => convertFileSrc(image.file),

  searches: () => call<string[]>('searches_list'),
  clearSearches: () => call<void>('searches_clear'),

  usageLog: (filter: UsageFilter) => call<{ rows: Usage[]; total: number }>('usage_log', { filter }),
  usageSummary: (filter: UsageFilter) => call<UsageSummary>('usage_summary', { filter }),

  /** `remember` is what goes into the search history: the user's words, not the AI's rewording. */
  search: (query: string, offset = 0, remember?: string, filters?: Filters) =>
    call<Video[]>('youtube_search', { query, offset, remember, filters }),
  video: (input: string) => call<Video>('youtube_video', { input }),
  transcript: (videoId: string) => call<Transcript>('youtube_transcript', { videoId }),
  /** Reads YouTube's captions again, in place of what is saved. */
  freshTranscript: (videoId: string) => call<Transcript>('youtube_transcript', { videoId, fresh: true }),
  /** Chapters, what people replay, likes. Only for videos with a transcript. */
  details: (videoId: string) => call<Video>('youtube_details', { videoId }),
  /** The videos behind a playlist link, a channel link or an @handle. At most 100. */
  list: (input: string) => call<VideoList>('youtube_list', { input }),

  speechReady: () => call<boolean>('speech_ready'),
  async transcribe(videoId: string, onProgress: (p: SpeechProgress) => void, signal: AbortSignal): Promise<Transcript> {
    const requestId = crypto.randomUUID();
    const channel = new Channel<SpeechProgress>();
    channel.onmessage = onProgress;
    const stop = () => void call('text_stop', { requestId });
    signal.addEventListener('abort', stop);
    try {
      return await call<Transcript>('speech_transcribe', { videoId, requestId, onProgress: channel });
    } finally {
      signal.removeEventListener('abort', stop);
    }
  },

  /** The video without its sound, to look at. Small is 144p, medium 360p, large at most 720p. */
  async screenVideo(videoId: string, size: 'small' | 'medium' | 'large', signal: AbortSignal): Promise<ArrayBuffer> {
    const requestId = crypto.randomUUID();
    const stop = () => void call('text_stop', { requestId });
    signal.addEventListener('abort', stop);
    try {
      return await call<ArrayBuffer>('screen_video', { videoId, size, requestId });
    } finally {
      signal.removeEventListener('abort', stop);
    }
  },
  /** Puts what the picture shows among the words of the transcript. An empty list takes it out. `video`: for one without a transcript. */
  saveScreen: (videoId: string, shown: Segment[], video?: Video) => call<void>('screen_save', { videoId, shown, video }),

  /** Best passages first. `any`: a passage need not contain every word. */
  searchLibrary: (query: string, { any = false, videos, limit = 60 }: { any?: boolean; videos?: string[]; limit?: number } = {}) =>
    call<Hit[]>('library_search', { query, any, videos, limit }),
  librarySize: () => call<number>('library_size'),
  /** Every video with a transcript, latest first, without descriptions. */
  libraryVideos: () => call<Video[]>('library_videos'),
  watched: () => call<Record<string, Watched>>('watched_list'),
  setWatched: (videoId: string, at: number, length: number) => call<void>('watched_set', { videoId, at, length }),
  highlights: (videoId?: string) => call<Highlight[]>('highlights_list', { videoId }),
  addHighlight: (videoId: string, start: number, text: string) => call<Highlight>('highlight_add', { videoId, start, text }),
  noteHighlight: (id: string, note: string) => call<void>('highlight_note', { id, note }),
  deleteHighlight: (id: string) => call<void>('highlight_delete', { id }),
  /** Paid answers worth reusing. */
  kept: <T>(keys: string[]) => call<Record<string, T | undefined>>('kept_get', { keys }),
  keep: (entries: Record<string, unknown>) => call<void>('kept_set', { entries }),

  follows: () => call<Follow[]>('follows_list'),
  addFollow: (input: string) => call<void>('follow_add', { input }),
  checkFollow: (id: string) => call<number>('follow_check', { id }),
  followSeen: (videoIds: string[]) => call<void>('follow_seen', { videoIds }),
  removeFollow: (id: string) => call<void>('follow_remove', { id }),

  /** Page that plays a video inside the app: add ?v=<id>&t=<seconds>. */
  /** What a bookmark in the browser asked to open, once. Empty when it was not on a video, playlist or channel. */
  takeLink: () => call<string | null>('link_take'),
  /** Calls back once it listens, as one may be waiting: it can be what started the app. Then for each new one. */
  onLink(tell: () => void) {
    const stop = listen('open-link', tell);
    stop.then(tell, tell);
    return () => void stop.then((off) => off(), () => {});
  },
  /** Opens the page with that bookmark in the user's browser. */
  openBookmarkPage: () => call<string>('bookmark_open'),
  playerUrl: () => call<string | null>('player_url'),
  suggest: (query: string) => call<string[]>('youtube_suggest', { query }),
  ytdlpVersion: () => call<string>('ytdlp_version'),
  updateYtdlp: () => call<string>('ytdlp_update'),
  /** Calls back when someone starts or stops waiting for a newer yt-dlp. Returns how to stop listening. */
  onReaderUpdate(tell: (waiting: boolean) => void) {
    const stop = listen<boolean>('reader-update', (e) => tell(e.payload));
    return () => void stop.then((off) => off(), () => {});
  },
  appVersion: () => call<string>('plugin:app|version'),
  openLicenses: () => call<void>('licenses_open'),

  async saveFile(name: string, data: Blob): Promise<boolean> {
    const url = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(data);
    });
    return call<boolean>('save_file', { name, base64: url.slice(url.indexOf(',') + 1) });
  },
  imageData: (id: string) => call<string>('image_data', { id }),
  /** The folder "Save to notes folder" writes to. Null until one is chosen. */
  notesDir: () => call<string | null>('notes_dir'),
  chooseNotesDir: () => call<string | null>('notes_choose'),
  saveNotes: (notes: Note[]) => call<{ name: string; beside: boolean }[]>('notes_save', { notes }),
  showNote: (key: string) => call<void>('notes_show', { key }),
  /** How an AI assistant starts this app as a server. `lasting`: false while it runs from somewhere temporary. */
  assistantLaunch: () => call<{ command: string; lasting: boolean }>('assistant_launch'),
  assistantLog: (limit: number) => call<Activity[]>('assistant_log', { limit }),
  connections: () => call<Connection[]>('assistant_connections'),
  connect: (client: Connection['client'], on: boolean) => call<void>('assistant_connect', { client, on }),
  /** A number that changes when something else, such as an assistant, wrote to the library. */
  outsideChanges: () => call<number>('outside_changes'),
  createBackup: (name: string) => call<boolean>('backup_create', { name }),
  restoreBackup: () => call<boolean>('backup_restore'),
  /** Those the app made by itself. */
  backups: () => call<Backups>('backups_list'),
  restoreSaved: (name: string) => call<void>('backup_restore_saved', { name }),
  /** The system print dialog, which also saves as PDF. */
  print: () => call<void>('print_page'),
  /** Lets macOS ask whether this app may notify. */
  allowNotifications: () => void call('notify_allow').catch(() => {}),
  /** A system notification, unless the user is looking at the app. `onOpen` runs if they click it. */
  notify: (title: string, body: string, onOpen?: () => void) =>
    void call<boolean>('notify', { title, body }).then((clicked) => { if (clicked) onOpen?.(); }, () => {}),
  openUrl: (url: string) => call<void>('plugin:opener|open_url', { url }),
};
