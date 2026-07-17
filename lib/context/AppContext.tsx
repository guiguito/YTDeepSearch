'use client';

import { createContext, useContext, useState, ReactNode } from 'react';
import { SelectedVideo, YouTubeVideo, VideoTranscript, SearchResultGroup, SearchRecommendation } from '@/types';
import { estimateTokenCount } from '@/lib/utils/tokenUtils';

// Available models
export const AVAILABLE_MODELS = {
  'gemini-3-flash-preview': {
    id: 'gemini-3-flash-preview',
    name: 'Gemini 3 Flash',
    description: 'Fast and efficient model',
    icon: '⚡',
  },
  'gemini-3.1-pro-preview': {
    id: 'gemini-3.1-pro-preview',
    name: 'Gemini 3.1 Pro',
    description: 'More capable model with advanced reasoning',
    icon: '🧠',
  },
} as const;

export type ModelId = keyof typeof AVAILABLE_MODELS;

interface AppContextType {
  selectedVideos: SelectedVideo[];
  addVideo: (video: YouTubeVideo, isAiSelected?: boolean, reason?: string, relevanceScore?: number, qualityScore?: number) => void;
  removeVideo: (videoId: string) => void;
  clearVideos: () => void;
  clearAll: () => void;
  isVideoSelected: (videoId: string) => boolean;
  topic: string;
  setTopic: (topic: string) => void;
  // Model selection
  selectedModel: ModelId;
  setSelectedModel: (model: ModelId) => void;
  // Transcript and token tracking
  transcripts: Record<string, VideoTranscript>;
  transcriptErrors: Set<string>; // Track videos with no transcript
  totalTokens: number;
  isLoadingTranscripts: boolean;
  fetchTranscript: (videoId: string) => Promise<void>;
  fetchAllTranscripts: () => Promise<void>;
  hasTranscript: (videoId: string) => boolean;
  // Project tracking
  currentProjectId: string | null;
  setCurrentProjectId: (id: string | null) => void;
  currentProjectName: string;
  setCurrentProjectName: (name: string) => void;
  // Search state (shared across all tabs)
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  searchResultGroups: SearchResultGroup[];
  setSearchResultGroups: (groups: SearchResultGroup[] | ((prev: SearchResultGroup[]) => SearchResultGroup[])) => void;
  recommendations: SearchRecommendation[];
  setRecommendations: (recs: SearchRecommendation[]) => void;
  isGeneratingQueries: boolean;
  setIsGeneratingQueries: (loading: boolean) => void;
  isSmartSelecting: boolean;
  setIsSmartSelecting: (loading: boolean) => void;
  isSearching: boolean; // Computed: true if any search is ongoing
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [selectedVideos, setSelectedVideos] = useState<SelectedVideo[]>([]);
  const [topic, setTopic] = useState('');
  const [selectedModel, setSelectedModel] = useState<ModelId>('gemini-3-flash-preview');
  const [transcripts, setTranscripts] = useState<Record<string, VideoTranscript>>({});
  const [transcriptErrors, setTranscriptErrors] = useState<Set<string>>(new Set());
  const [isLoadingTranscripts, setIsLoadingTranscripts] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [currentProjectName, setCurrentProjectName] = useState<string>('');
  
  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResultGroups, setSearchResultGroups] = useState<SearchResultGroup[]>([]);
  const [recommendations, setRecommendations] = useState<SearchRecommendation[]>([]);
  const [isGeneratingQueries, setIsGeneratingQueries] = useState(false);
  const [isSmartSelecting, setIsSmartSelecting] = useState(false);

  const addVideo = (video: YouTubeVideo, isAiSelected = false, reason?: string, relevanceScore?: number, qualityScore?: number) => {
    setSelectedVideos((prev) => {
      // Check if already selected
      if (prev.some((v) => v.id === video.id)) {
        return prev;
      }
      
      const selectedVideo: SelectedVideo = {
        ...video,
        isAiSelected,
        selectionReason: reason,
        relevanceScore,
        qualityScore,
        addedAt: new Date(),
      };
      
      return [...prev, selectedVideo];
    });
  };

  const removeVideo = (videoId: string) => {
    setSelectedVideos((prev) => prev.filter((v) => v.id !== videoId));
  };

  const clearVideos = () => {
    setSelectedVideos([]);
  };

  const clearAll = () => {
    setSelectedVideos([]);
    setTopic('');
    setTranscripts({});
    setTranscriptErrors(new Set());
    setCurrentProjectId(null);
    setCurrentProjectName('');
    setSearchQuery('');
    setSearchResultGroups([]);
    setRecommendations([]);
    setIsGeneratingQueries(false);
    setIsSmartSelecting(false);
  };

  // Calculate total tokens from all transcripts
  const totalTokens = Object.values(transcripts).reduce((total, transcript) => {
    return total + estimateTokenCount(transcript.transcript);
  }, 0);

  // Fetch transcript for a single video
  const fetchTranscript = async (videoId: string) => {
    try {
      const response = await fetch('/api/transcripts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          videos: selectedVideos.filter(v => v.id === videoId)
        }),
      });
      
      const data = await response.json();
      if (data.success && data.data[videoId]) {
        setTranscripts(prev => ({
          ...prev,
          [videoId]: data.data[videoId]
        }));
      }
    } catch (error) {
      console.error('Error fetching transcript:', error);
    }
  };

  // Fetch transcripts for all selected videos
  const fetchAllTranscripts = async () => {
    if (selectedVideos.length === 0) return;
    
    setIsLoadingTranscripts(true);
    try {
      const response = await fetch('/api/transcripts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videos: selectedVideos }),
      });
      
      const data = await response.json();
      if (data.success) {
        setTranscripts(data.data);
        
        // Track videos without transcripts
        const fetchedIds = new Set(Object.keys(data.data));
        const errors = new Set<string>();
        selectedVideos.forEach(video => {
          if (!fetchedIds.has(video.id)) {
            errors.add(video.id);
          }
        });
        setTranscriptErrors(errors);
      }
    } catch (error) {
      console.error('Error fetching transcripts:', error);
    } finally {
      setIsLoadingTranscripts(false);
    }
  };

  const isVideoSelected = (videoId: string) => {
    return selectedVideos.some((v) => v.id === videoId);
  };

  const hasTranscript = (videoId: string) => {
    return !!transcripts[videoId] && !transcriptErrors.has(videoId);
  };
  
  // Computed: check if any search is ongoing
  const isSearching = isGeneratingQueries || isSmartSelecting || searchResultGroups.some(g => g.isLoading);

  return (
    <AppContext.Provider
      value={{
        selectedVideos,
        addVideo,
        removeVideo,
        clearVideos,
        clearAll,
        isVideoSelected,
        topic,
        setTopic,
        selectedModel,
        setSelectedModel,
        transcripts,
        transcriptErrors,
        totalTokens,
        isLoadingTranscripts,
        fetchTranscript,
        fetchAllTranscripts,
        hasTranscript,
        currentProjectId,
        setCurrentProjectId,
        currentProjectName,
        setCurrentProjectName,
        searchQuery,
        setSearchQuery,
        searchResultGroups,
        setSearchResultGroups,
        recommendations,
        setRecommendations,
        isGeneratingQueries,
        setIsGeneratingQueries,
        isSmartSelecting,
        setIsSmartSelecting,
        isSearching,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
