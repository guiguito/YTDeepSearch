export interface Video {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  channelName: string;
  channelId: string;
  duration: string;
  viewCount: number;
  likeCount?: number | null;
  subscriberCount?: number | null;
  /** Epoch ms. Approximate in search results, exact once the transcript is read. */
  publishedAt?: number | null;
  url: string;
  /** Absent when nobody looked, empty when the video has none. */
  chapters?: Chapter[];
  /** How often each hundredth of the video is replayed, from 0 to 1. */
  replayed?: number[];
}

export interface Chapter { start: number; title: string }

/** Seconds. */
export interface Watched { at: number; length: number }

export interface Filters {
  length: '' | 'short' | 'medium' | 'long';
  date: '' | 'week' | 'month' | 'year';
  sort: '' | 'views' | 'newest';
}

export interface SelectedVideo extends Video {
  pickedByAi?: boolean;
  reason?: string;
}

/** `shown`: read from the picture rather than heard. */
export interface Segment { text: string; start: number; duration: number; shown?: boolean }

export interface Transcript {
  videoId: string;
  language: string;
  auto: boolean;
  /** Made by this app from the sound, because the video had no captions. */
  local?: boolean;
  segments: Segment[];
  video: Video | null;
}

/** A half-minute of a transcript. Matched words sit between \u0002 and \u0003. */
export interface Hit { videoId: string; start: number; text: string; video: Video }

export interface Highlight { id: string; videoId: string; start: number; text: string; note: string; video: Video; createdAt: number }

export interface Follow {
  id: string;
  kind: 'channel' | 'topic';
  name: string;
  source: string;
  createdAt: number;
  checkedAt: number | null;
  error: string | null;
  videos: (Video & { isNew: boolean })[];
}

export interface VideoList { title: string; videos: Video[]; total: number | null }

export interface SpeechProgress { stage: 'model' | 'audio' | 'speech'; percent: number }

/** One numbered source, in the order citations were numbered against. */
export interface Source {
  videoId: string;
  title: string;
  channelName: string;
  url: string;
  duration: string;
}

export interface Icebreaker { question: string; category: string }

export interface Project {
  id: string;
  name: string;
  topic: string;
  videos: SelectedVideo[];
  icebreakers: Icebreaker[];
  createdAt: number;
  updatedAt: number;
  openedAt: number;
  contentCount: number;
  messageCount: number;
  cost: number;
}

export interface Message {
  id: string;
  projectId: string;
  role: 'user' | 'assistant';
  content: string;
  sources: Source[];
  cost: number | null;
  model: string | null;
  createdAt: number;
}

export interface Illustration {
  id: string;
  contentId: string;
  file: string;
  prompt: string;
  model: string;
  createdAt: number;
}

export interface Version { version: number; note: string; content: string; createdAt: number }

export interface Content {
  id: string;
  projectId: string | null;
  projectName: string | null;
  typeId: string;
  title: string;
  topic: string;
  content: string;
  sources: Source[];
  version: number;
  coverId: string | null;
  createdAt: number;
  updatedAt: number;
  images: Illustration[];
  versions: Version[];
}

export type NewContent = Pick<Content, 'projectId' | 'typeId' | 'title' | 'topic' | 'content' | 'sources'>;

export type CliTool = 'claude' | 'codex' | 'vibe' | 'antigravity';
/** `signedIn` is null when the tool cannot tell. */
export interface CliStatus { tool: CliTool; found: boolean; signedIn: boolean | null }

export interface Settings {
  /** Where text is written. OpenRouter unless set. */
  provider?: 'openrouter' | CliTool;
  cliModels?: Partial<Record<CliTool, string>>;
  textModel?: string;
  imageModel?: string;
  theme?: 'light' | 'dark' | 'system';
  identity?: string;
  writingStyle?: string;
  /** USD. Zero or absent means no alert. */
  monthlyBudget?: number;
  setupDone?: boolean;
  /** Compare each new answer's citations with the transcripts. On unless false. */
  checkCitations?: boolean;
  /** Write a brief whenever followed channels or topics have news. Off unless true. */
  autoBrief?: boolean;
  /** The tip about the bookmark for YouTube was used or dismissed. */
  bookmarkSeen?: boolean;
  /** AI assistants may read the library. Off unless true. */
  assistants?: boolean;
  /** And add to it. Means nothing without `assistants`. */
  assistantsAdd?: boolean;
}

export interface Model {
  id: string;
  name: string;
  description: string;
  kind: 'text' | 'image';
  created: number;
  context: number;
  promptPrice: number;
  completionPrice: number;
  aspectRatios: string[];
  /** Whether it can be shown pictures. */
  sees?: boolean | null;
}

/** Something an AI assistant did. */
export interface Activity { at: number; client: string; tool: string; detail: string }

/** An AI assistant this app can set itself up in. */
export interface Connection {
  client: 'claude-code' | 'claude-desktop';
  /** It is on this computer. */
  found: boolean;
  /** `other`: our name is taken, for example by a copy of this app that has moved. */
  setup: 'none' | 'added' | 'other';
  /** When it last got through to this app. */
  seen: number | null;
}
export interface Backups { saved: { name: string; at: number; size: number }[]; error: string | null }
export interface Deleted { id: string; kind: 'document' | 'project' | 'chat' | 'illustration'; title: string; deletedAt: number }

export interface KeyInfo { limitRemaining: number | null; usage: number | null }
export interface KeyStatus { present: boolean; hint: string | null }

/** `cost` is null when it counts in a plan the user has elsewhere. */
export interface TextResult { text: string; model: string; cost: number | null; truncated: boolean; cancelled: boolean }

export interface UsageFilter {
  from?: number;
  to?: number;
  model?: string;
  feature?: string;
  status?: string;
  projectId?: string;
  limit?: number;
  offset?: number;
}

export interface Usage {
  id: string;
  createdAt: number;
  kind: 'text' | 'image';
  feature: string;
  model: string;
  provider: string | null;
  projectId: string | null;
  projectName: string | null;
  generationId: string | null;
  promptTokens: number;
  completionTokens: number;
  reasoningTokens: number;
  cachedTokens: number;
  cost: number;
  durationMs: number;
  status: 'ok' | 'error' | 'stopped';
  error: string | null;
}

export interface Bucket { key: string; label: string | null; cost: number; calls: number; tokens: number }

export interface UsageSummary {
  cost: number;
  calls: number;
  failed: number;
  promptTokens: number;
  completionTokens: number;
  byDay: Bucket[];
  byModel: Bucket[];
  byFeature: Bucket[];
  byProject: Bucket[];
}
