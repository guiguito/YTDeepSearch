'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState, Suspense } from 'react';
import { useApp } from '@/lib/context/AppContext';
import { Header } from '@/components/Header';
import { YouTubeVideo, YouTubeSearchResult, SearchRecommendation } from '@/types';
import { VideoCard } from '@/components/video/VideoCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { Search, Sparkles, ArrowLeft, FileText, MessageSquare, Trash2, ArrowUpDown, Calendar, Eye } from 'lucide-react';
import { ContextTracker } from '@/components/ui/context-tracker';

function DashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const topicParam = searchParams.get('topic') || '';
  const timestampParam = searchParams.get('t') || '';
  
  const { 
    selectedVideos, 
    addVideo, 
    removeVideo, 
    isVideoSelected, 
    topic, 
    setTopic, 
    clearAll,
    totalTokens,
    isLoadingTranscripts,
    fetchAllTranscripts
  } = useApp();
  
  const [searchQuery, setSearchQuery] = useState(topicParam);
  const [searchResults, setSearchResults] = useState<YouTubeVideo[]>([]);
  const [recommendations, setRecommendations] = useState<SearchRecommendation[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string>();
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isSmartSelecting, setIsSmartSelecting] = useState(false);
  const [error, setError] = useState<string>();
  const [sortBy, setSortBy] = useState<'relevance' | 'date' | 'views'>('relevance');

  // Handle initialization from URL parameters
  useEffect(() => {
    if (topicParam && timestampParam) {
      // This is a NEW search session from main page (has timestamp)
      clearAll();
      setSearchResults([]);
      setRecommendations([]);
      setNextPageToken(undefined);
      setError(undefined);
      
      // Use setTimeout to ensure state is cleared before setting new values
      setTimeout(() => {
        setTopic(topicParam);
        setSearchQuery(topicParam);
        performSearch(topicParam);
        loadRecommendations(topicParam);
      }, 0);
    } else if (topicParam && !topic && searchResults.length === 0) {
      // Fallback for direct navigation without timestamp
      clearAll();
      setTimeout(() => {
        setTopic(topicParam);
        setSearchQuery(topicParam);
        performSearch(topicParam);
        loadRecommendations(topicParam);
      }, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicParam, timestampParam]);

  // Automatically fetch transcripts when selected videos change
  useEffect(() => {
    if (selectedVideos.length > 0) {
      fetchAllTranscripts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVideos.length]);

  const performSearch = async (query: string, pageToken?: string) => {
    if (!query.trim()) return;

    const isLoadingMore = !!pageToken;
    if (isLoadingMore) {
      setIsLoadingMore(true);
    } else {
      setIsSearching(true);
      setError(undefined);
    }

    try {
      const params = new URLSearchParams({
        q: query,
        maxResults: '10',
        ...(pageToken && { pageToken }),
      });

      const response = await fetch(`/api/search?${params}`);
      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to search videos');
      }

      const result: YouTubeSearchResult = data.data;

      if (isLoadingMore) {
        setSearchResults(prev => [...prev, ...result.videos]);
      } else {
        setSearchResults(result.videos);
        // Only trigger smart selection if no videos are currently selected (new search session)
        if (result.videos.length > 0 && selectedVideos.length === 0) {
          setTimeout(() => {
            smartSelectVideos(result.videos, query);
          }, 500);
        }
      }

      setNextPageToken(result.nextPageToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      console.error('Search error:', err);
    } finally {
      setIsSearching(false);
      setIsLoadingMore(false);
    }
  };

  const smartSelectVideos = async (videos: YouTubeVideo[], searchTopic: string) => {
    setIsSmartSelecting(true);
    try {
      const response = await fetch('/api/smart-select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videos: videos.slice(0, 10), // Analyze first 10
          topic: searchTopic,
          maxSelection: 3,
        }),
      });

      const data = await response.json();
      if (data.success && data.data.selectedVideos) {
        // Add AI-selected videos
        data.data.selectedVideos.forEach((video: YouTubeVideo) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const analysis = data.data.analyses.find((a: any) => a.videoId === video.id);
          addVideo(video, true, analysis?.reasoning);
        });
      }
    } catch (err) {
      console.error('Smart selection error:', err);
    } finally {
      setIsSmartSelecting(false);
    }
  };

  const loadRecommendations = async (searchTopic: string) => {
    try {
      const response = await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: searchTopic, count: 5 }),
      });

      const data = await response.json();
      if (data.success) {
        setRecommendations(data.data);
      }
    } catch (err) {
      console.error('Recommendations error:', err);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      // Only clear search results, NOT selected videos for follow-up searches
      setSearchResults([]);
      setRecommendations([]);
      setNextPageToken(undefined);
      setError(undefined);
      
      setTopic(searchQuery);
      performSearch(searchQuery);
      loadRecommendations(searchQuery);
    }
  };

  const handleRecommendationClick = (query: string) => {
    // Only clear search results, NOT selected videos for follow-up searches
    setSearchResults([]);
    setRecommendations([]);
    setNextPageToken(undefined);
    setError(undefined);
    
    setSearchQuery(query);
    setTopic(query);
    performSearch(query);
    loadRecommendations(query);
  };

  // Sort search results
  const sortedResults = [...searchResults].sort((a, b) => {
    if (sortBy === 'date') {
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    } else if (sortBy === 'views') {
      return (b.viewCount || 0) - (a.viewCount || 0);
    }
    return 0; // relevance - keep original order
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <Header />
      {/* Action Bar */}
      <div className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-16 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => {
                // Clear all state when going back to main page
                clearAll();
                setSearchQuery('');
                setSearchResults([]);
                setRecommendations([]);
                router.push('/');
              }}
              className="gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => router.push('/generate')}
                disabled={selectedVideos.length === 0}
                className="gap-2"
              >
                <FileText className="w-4 h-4" />
                Generate Report ({selectedVideos.length})
              </Button>
              <Button
                onClick={() => router.push('/chat')}
                disabled={selectedVideos.length === 0}
                className="gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                Chat with Videos ({selectedVideos.length})
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Selected Videos Section */}
        {selectedVideos.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-yellow-500" />
                Selected Videos ({selectedVideos.length})
              </h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => selectedVideos.forEach(v => removeVideo(v.id))}
                className="gap-2 text-destructive"
              >
                <Trash2 className="w-4 h-4" />
                Clear All
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {selectedVideos.map((video) => (
                <VideoCard
                  key={video.id}
                  video={video}
                  isSelected={true}
                  onRemove={() => removeVideo(video.id)}
                  showAIBadge={video.isAiSelected}
                  aiReason={video.selectionReason}
                />
              ))}
            </div>
          </Card>
        )}

        {/* Context Window Tracker */}
        {selectedVideos.length > 0 && (
          <ContextTracker 
            tokenCount={totalTokens}
            isLoading={isLoadingTranscripts}
          />
        )}

        {/* Search Bar */}
        <Card className="p-4">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for videos..."
                className="pl-10"
              />
            </div>
            <Button type="submit" disabled={isSearching}>
              {isSearching ? 'Searching...' : 'Search'}
            </Button>
          </form>
        </Card>

        {/* Search Recommendations */}
        {recommendations.length > 0 && (
          <div>
            <h3 className="text-sm font-medium mb-2">Recommended Searches</h3>
            <div className="flex flex-wrap gap-2">
              {recommendations.map((rec, index) => (
                <Badge
                  key={index}
                  variant="outline"
                  className="cursor-pointer hover:bg-primary hover:text-primary-foreground transition-colors"
                  onClick={() => handleRecommendationClick(rec.query)}
                >
                  {rec.query}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* AI Smart Selection Status */}
        {isSmartSelecting && (
          <Card className="p-4 bg-yellow-50 dark:bg-yellow-950/20 border-yellow-200">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-yellow-600 animate-pulse" />
              <span className="text-sm font-medium">AI is analyzing videos and making smart selections...</span>
            </div>
          </Card>
        )}

        {/* Error Message */}
        {error && (
          <Card className="p-4 bg-destructive/10 border-destructive/20">
            <p className="text-destructive text-sm">{error}</p>
          </Card>
        )}

        {/* Search Results */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">
              Search Results {searchResults.length > 0 && `(${searchResults.length})`}
            </h2>
            {searchResults.length > 0 && (
              <div className="flex gap-2">
                <Button
                  variant={sortBy === 'relevance' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSortBy('relevance')}
                >
                  Relevance
                </Button>
                <Button
                  variant={sortBy === 'date' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSortBy('date')}
                >
                  Date
                </Button>
                <Button
                  variant={sortBy === 'views' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSortBy('views')}
                >
                  Views
                </Button>
              </div>
            )}
          </div>
          
          {isSearching ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <Card key={i} className="overflow-hidden">
                  <Skeleton className="aspect-video w-full" />
                  <div className="p-4 space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-8 w-full mt-4" />
                  </div>
                </Card>
              ))}
            </div>
          ) : searchResults.length > 0 ? (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {sortedResults.map((video) => (
                  <VideoCard
                    key={video.id}
                    video={video}
                    isSelected={isVideoSelected(video.id)}
                    onSelect={() => addVideo(video)}
                    onRemove={() => removeVideo(video.id)}
                  />
                ))}
              </div>
              
              {nextPageToken && (
                <div className="mt-6 text-center">
                  <Button
                    onClick={() => performSearch(searchQuery, nextPageToken)}
                    disabled={isLoadingMore}
                    variant="outline"
                    size="lg"
                  >
                    {isLoadingMore ? 'Loading...' : 'Load More Videos'}
                  </Button>
                </div>
              )}
            </>
          ) : topic ? (
            <Card className="p-8">
              <p className="text-center text-muted-foreground">
                No results found. Try a different search term.
              </p>
            </Card>
          ) : (
            <Card className="p-8">
              <p className="text-center text-muted-foreground">
                Enter a search term to find videos
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading...</div>}>
      <DashboardContent />
    </Suspense>
  );
}
