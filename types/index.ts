// YouTube Video Types
export interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  channelName: string;
  channelId: string;
  duration: string;
  viewCount: number;
  likeCount?: number;
  commentCount?: number;
  publishedAt: string;
  url: string;
}

export interface YouTubeSearchResult {
  videos: YouTubeVideo[];
  nextPageToken?: string;
  prevPageToken?: string;
  totalResults: number;
}

export interface ChannelStats {
  subscriberCount: number;
  videoCount: number;
  viewCount: number;
}

// Video Selection Types
export interface SelectedVideo extends YouTubeVideo {
  isAiSelected: boolean;
  selectionReason?: string;
  addedAt: Date;
}

// Transcript Types
export interface TranscriptSegment {
  text: string;
  start: number;
  duration: number;
}

export interface VideoTranscript {
  videoId: string;
  transcript: string;
  segments: TranscriptSegment[];
  language: string;
  fetchedAt: Date;
}

export interface CachedTranscript {
  videoId: string;
  transcript: string;
  title: string;
  description: string;
  channelName: string;
  duration: string;
  fetchedAt: number;
  language: string;
}

// AI Selection Types
export interface VideoAnalysis {
  videoId: string;
  relevanceScore: number;
  qualityScore: number;
  reasoning: string;
  isRecommended: boolean;
}

export interface SmartSelectionResult {
  selectedVideos: YouTubeVideo[];
  analyses: VideoAnalysis[];
}

// Search Recommendation Types
export interface SearchRecommendation {
  query: string;
  reason: string;
}

// Content Generation Types
export interface ContentGenerationRequest {
  videos: SelectedVideo[];
  topic: string;
  format?: 'markdown' | 'html';
}

export interface ContentGenerationResponse {
  content: string;
  summary: string;
  keyTopics: string[];
  sources: {
    videoId: string;
    title: string;
    relevantSections: string[];
  }[];
}

// Chat Types
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  sources?: {
    videoId: string;
    title: string;
    timestamp?: string;
  }[];
}

export interface ChatContext {
  videos: SelectedVideo[];
  transcripts: VideoTranscript[];
  topic: string;
}

export interface ChatRequest {
  message: string;
  context: ChatContext;
  history: ChatMessage[];
}

export interface ChatResponse {
  message: string;
  sources?: {
    videoId: string;
    title: string;
    timestamp?: string;
    excerpt: string;
  }[];
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    code?: string;
  };
}

// Search Result Group Types
export interface SearchResultGroup {
  id: string;
  query: string;
  reason: string;
  type: 'direct' | 'foundational' | 'practical' | 'advanced';
  results: YouTubeVideo[];
  nextPageToken?: string;
  sortBy: 'relevance' | 'date' | 'views' | 'duration';
  isLoading: boolean;
  isCollapsed: boolean;
  error?: string;
}

// App State Types
export interface SearchState {
  query: string;
  results: YouTubeVideo[];
  nextPageToken?: string;
  isLoading: boolean;
  error?: string;
}

export interface SelectionState {
  selectedVideos: SelectedVideo[];
  count: number;
}

export interface AppMode {
  mode: 'search' | 'dashboard' | 'generate' | 'chat';
  topic: string;
}

// Database Schema Types
export interface DbTranscript {
  video_id: string;
  transcript: string;
  title: string;
  description: string;
  channel_name: string;
  duration: string;
  fetched_at: number;
  language: string;
}
