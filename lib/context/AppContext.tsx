'use client';

import { createContext, useContext, useState, ReactNode } from 'react';
import { SelectedVideo, YouTubeVideo, VideoTranscript } from '@/types';
import { estimateTokenCount } from '@/lib/utils/tokenUtils';

// Available models
export const AVAILABLE_MODELS = {
  'gemini-2.5-flash': {
    id: 'gemini-2.5-flash',
    name: 'Gemini 2.5 Flash',
    description: 'Fast and efficient model',
    icon: '⚡',
  },
  'gemini-2.5-pro': {
    id: 'gemini-2.5-pro',
    name: 'Gemini 2.5 Pro',
    description: 'More capable model with advanced reasoning',
    icon: '🧠',
  },
} as const;

export type ModelId = keyof typeof AVAILABLE_MODELS;

interface AppContextType {
  selectedVideos: SelectedVideo[];
  addVideo: (video: YouTubeVideo, isAiSelected?: boolean, reason?: string) => void;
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
  totalTokens: number;
  isLoadingTranscripts: boolean;
  fetchTranscript: (videoId: string) => Promise<void>;
  fetchAllTranscripts: () => Promise<void>;
  // Project tracking
  currentProjectId: string | null;
  setCurrentProjectId: (id: string | null) => void;
  currentProjectName: string;
  setCurrentProjectName: (name: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [selectedVideos, setSelectedVideos] = useState<SelectedVideo[]>([]);
  const [topic, setTopic] = useState('');
  const [selectedModel, setSelectedModel] = useState<ModelId>('gemini-2.5-flash');
  const [transcripts, setTranscripts] = useState<Record<string, VideoTranscript>>({});
  const [isLoadingTranscripts, setIsLoadingTranscripts] = useState(false);
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [currentProjectName, setCurrentProjectName] = useState<string>('');

  const addVideo = (video: YouTubeVideo, isAiSelected = false, reason?: string) => {
    setSelectedVideos((prev) => {
      // Check if already selected
      if (prev.some((v) => v.id === video.id)) {
        return prev;
      }
      
      const selectedVideo: SelectedVideo = {
        ...video,
        isAiSelected,
        selectionReason: reason,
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
    setCurrentProjectId(null);
    setCurrentProjectName('');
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
        totalTokens,
        isLoadingTranscripts,
        fetchTranscript,
        fetchAllTranscripts,
        currentProjectId,
        setCurrentProjectId,
        currentProjectName,
        setCurrentProjectName,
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
