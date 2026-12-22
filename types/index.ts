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
}

export interface SelectedVideo extends Video {
  pickedByAi?: boolean;
  reason?: string;
}

export interface Segment { text: string; start: number; duration: number }

export interface Transcript {
  videoId: string;
  language: string;
  auto: boolean;
  segments: Segment[];
  video: Video | null;
}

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

export interface Settings {
  textModel?: string;
  imageModel?: string;
  theme?: 'light' | 'dark' | 'system';
  identity?: string;
  writingStyle?: string;
  /** USD. Zero or absent means no alert. */
  monthlyBudget?: number;
  setupDone?: boolean;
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
}

export interface KeyInfo { limitRemaining: number | null; usage: number | null }
export interface KeyStatus { present: boolean; hint: string | null }

export interface TextResult { text: string; model: string; cost: number; truncated: boolean; cancelled: boolean }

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
