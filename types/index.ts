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
  relevanceScore?: number;
  qualityScore?: number;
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
  personalization?: {
    identity?: string;
    writingStyle?: string;
  };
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
  personalization?: {
    identity?: string;
    writingStyle?: string;
  };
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
export interface ApiResponse<T = unknown> {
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

// Project/Workspace Types
export interface Project {
  id: string;
  name: string;
  description?: string;
  topic: string;
  videoIds: string[];
  createdAt: number; // timestamp
  updatedAt: number; // timestamp
  lastAccessedAt: number; // timestamp
  tags: string[];
  thumbnail?: string; // First video thumbnail
  videoCount: number;
  totalDuration: number; // Sum of all video durations in seconds
  userId: string;
}

export interface CreateProjectData {
  name: string;
  description?: string;
  topic: string;
  videoIds: string[];
  tags?: string[];
  thumbnail?: string;
  videoCount: number;
  totalDuration: number;
}

export interface UpdateProjectData {
  name?: string;
  description?: string;
  topic?: string;
  videoIds?: string[];
  tags?: string[];
  thumbnail?: string;
  videoCount?: number;
  totalDuration?: number;
}

// User Preferences Types
export interface UserPreferences {
  userId: string;
  theme: 'light' | 'dark' | 'system';
  defaultContentType: 'blog' | 'twitter' | 'linkedin' | 'report' | 'outline';
  maxVideos: number;
  keyboardShortcutsEnabled: boolean;
  autoSaveEnabled: boolean;
  recentProjectIds: string[]; // Last 5 project IDs
  favoriteTopics: string[];
  identity?: string; // Who am I? - user's self-description
  writingStyle?: string; // User's preferred writing style
  updatedAt: number; // timestamp
}

export interface UpdateUserPreferencesData {
  theme?: 'light' | 'dark' | 'system';
  defaultContentType?: 'blog' | 'twitter' | 'linkedin' | 'report' | 'outline';
  maxVideos?: number;
  keyboardShortcutsEnabled?: boolean;
  autoSaveEnabled?: boolean;
  recentProjectIds?: string[];
  favoriteTopics?: string[];
  identity?: string;
  writingStyle?: string;
}

// Search History Types
export interface SearchHistory {
  id: string;
  userId: string;
  query: string;
  timestamp: number;
  resultCount?: number;
  videoIdsFound?: string[];
}

export interface CreateSearchHistoryData {
  query: string;
  resultCount?: number;
  videoIdsFound?: string[];
}

// Content Version Types
export interface ContentVersion {
  version: number;
  content: string;
  createdAt: number;
  editedBy?: string; // user who made the edit
  changeDescription?: string; // optional description of what changed
}

// Illustration Types
export interface Illustration {
  id: string;
  url: string;
  prompt: string;
  createdAt: number;
  storagePath: string;
}

// Generated Content Types
export interface GeneratedContent {
  id: string;
  userId: string;
  projectId?: string;
  type: 'blog' | 'twitter' | 'linkedin' | 'report' | 'outline' | 'custom';
  title: string;
  content: string;
  topic: string;
  videoIds: string[];
  customInstructions?: string;
  tokenCount?: number;
  createdAt: number;
  updatedAt: number;
  versions?: ContentVersion[]; // version history
  currentVersion?: number; // track current version number
  illustrations?: Illustration[]; // array of illustrations
  defaultIllustrationId?: string; // ID of default illustration
}

export interface CreateGeneratedContentData {
  projectId?: string;
  type: 'blog' | 'twitter' | 'linkedin' | 'report' | 'outline' | 'custom';
  title: string;
  content: string;
  topic: string;
  videoIds: string[];
  customInstructions?: string;
  tokenCount?: number;
}

export interface UpdateGeneratedContentData {
  title?: string;
  content?: string;
  customInstructions?: string;
}

// Chat History Types
export interface ChatConversation {
  id: string;
  userId: string;
  projectId?: string;
  title: string;
  topic: string;
  videoIds: string[];
  icebreakers?: Array<{
    question: string;
    category: string;
  }>;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
  lastMessageAt: number;
}

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  sources?: {
    videoId: string;
    title: string;
    timestamp?: string;
    excerpt?: string;
  }[];
}

export interface CreateChatConversationData {
  projectId?: string;
  title: string;
  topic: string;
  videoIds: string[];
  icebreakers?: Array<{
    question: string;
    category: string;
  }>;
}

export interface CreateChatMessageData {
  role: 'user' | 'assistant';
  content: string;
  sources?: {
    videoId: string;
    title: string;
    timestamp?: string;
    excerpt?: string;
  }[];
}
