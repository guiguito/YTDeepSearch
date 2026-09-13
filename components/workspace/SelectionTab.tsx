'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import { useApp } from '@/lib/context/AppContext';
import { useProjects } from '@/hooks/useProjects';
import { useSearchHistory } from '@/hooks/useSearchHistory';
import { useAuth } from '@/lib/context/AuthContext';
import { parseDuration } from '@/lib/utils/dateUtils';
import { LoginButton } from '@/components/auth/LoginButton';
import { toast } from 'sonner';
import { YouTubeVideo, SearchResultGroup } from '@/types';
import { VideoCard } from '@/components/video/VideoCard';
import SearchResultCard from '@/components/SearchResultCard';
import { AddVideoDialog } from '@/components/AddVideoDialog';
import { SearchSuggestions } from '@/components/SearchSuggestions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Search, Sparkles, Trash2, Plus, AlertTriangle } from 'lucide-react';
import { ContextTracker } from '@/components/ui/context-tracker';
import { GeneratedSearchQuery } from '@/lib/ai/search-queries';
import { apiFetch } from '@/lib/api/client';
import { toProjectVideos, fromProjectVideo } from '@/lib/firebase/firestore';

export function SelectionTab() {
  const searchParams = useSearchParams();
  const topicParam = searchParams.get('topic') || '';
  const projectIdParam = searchParams.get('projectId') || '';
  const { getProject, updateProject, createProject } = useProjects();
  const { addSearch } = useSearchHistory();
  const { user } = useAuth();
  
  const { 
    selectedVideos, 
    addVideo, 
    removeVideo, 
    topic, 
    setTopic, 
    totalTokens,
    isLoadingTranscripts,
    fetchAllTranscripts,
    hasTranscript,
    currentProjectId,
    setCurrentProjectId,
    setCurrentProjectName,
    // Global search state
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
  } = useApp();
  const [globalError, setGlobalError] = useState<string>();
  const [isAddVideoDialogOpen, setIsAddVideoDialogOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const isCreatingProjectRef = useRef(false);

  // Load project from URL if projectId is provided
  useEffect(() => {
    const loadProjectData = async () => {
      if (!projectIdParam) return;

      // If this project is already loaded with a selection, don't reload on tab switch
      if (currentProjectId === projectIdParam && selectedVideos.length > 0) {
        return;
      }

      try {
        const project = await getProject(projectIdParam);
        if (project) {
          setCurrentProjectId(project.id);
          setCurrentProjectName(project.name);
          setTopic(project.topic);
          setSearchQuery(project.topic);
          
          if (project.videos?.length) {
            // Snapshot path: restores the AI's badges, scores and reasoning, and
            // costs no YouTube quota.
            project.videos.forEach((v) => {
              addVideo(fromProjectVideo(v), v.isAiSelected, v.selectionReason, v.relevanceScore, v.qualityScore);
            });
          } else {
            // Legacy projects stored ids only; rehydrate from the API and accept
            // that the AI metadata is gone for good.
            const videoDetailsResponse = await apiFetch('/api/videos/details', {
              method: 'POST',
              body: JSON.stringify({ videoIds: project.videoIds }),
            });

            const videoDetailsData = await videoDetailsResponse.json();
            if (videoDetailsData.success && videoDetailsData.data) {
              videoDetailsData.data.forEach((video: YouTubeVideo) => {
                addVideo(video, false);
              });
            }
          }
          
          loadRecommendations(project.topic);
        } else {
          setGlobalError('Project not found');
        }
      } catch (err) {
        console.error('Error loading project:', err);
        setGlobalError('Failed to load project');
      }
    };
    
    loadProjectData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectIdParam, currentProjectId, selectedVideos.length]);

  // Sync searchQuery with topic param on initial load
  useEffect(() => {
    if (topicParam && !searchQuery) {
      setSearchQuery(topicParam);
    }
  }, [topicParam, searchQuery, setSearchQuery]);

  // Initial search when landing from Home with a topic (no project)
  useEffect(() => {
    // Need a topic and no project
    if (!topicParam || projectIdParam) {
      return;
    }

    // If we already have a selection or search results, don't auto-search again
    if (selectedVideos.length > 0 || searchResultGroups.length > 0) {
      return;
    }

    setGlobalError(undefined);
    isCreatingProjectRef.current = false;

    setTopic(topicParam);
    setSearchQuery(topicParam);
    executeMultiSearch(topicParam, true);
    loadRecommendations(topicParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topicParam, projectIdParam, selectedVideos.length, searchResultGroups.length]);

  // Automatically fetch transcripts when selected videos change (debounced)
  useEffect(() => {
    if (selectedVideos.length > 0) {
      const debounce = setTimeout(() => {
        fetchAllTranscripts();
      }, 1000); // Wait 1 second after last video is added
      
      return () => clearTimeout(debounce);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVideos.length]);

  // Auto-save project when videos are selected
  useEffect(() => {
    const autoSaveProject = async () => {
      if (selectedVideos.length > 0 && !currentProjectId && topic && user && !isCreatingProjectRef.current) {
        isCreatingProjectRef.current = true;
        try {
          const videoIds = selectedVideos.map(v => v.id);
          const totalDuration = selectedVideos.reduce((sum, v) => sum + parseDuration(v.duration), 0);

          const projectId = await createProject({
            name: topic,
            topic,
            videoIds,
            videos: toProjectVideos(selectedVideos),
            videoCount: selectedVideos.length,
            totalDuration,
            thumbnail: selectedVideos[0]?.thumbnail,
          });

          if (projectId) {
            setCurrentProjectId(projectId);
            setCurrentProjectName(topic);
            toast.success('Project created automatically');
          }
        } catch (error) {
          console.error('Auto-save project error:', error);
        } finally {
          isCreatingProjectRef.current = false;
        }
      } else if (selectedVideos.length > 0 && currentProjectId && user) {
        try {
          const videoIds = selectedVideos.map(v => v.id);
          const totalDuration = selectedVideos.reduce((sum, v) => sum + parseDuration(v.duration), 0);

          await updateProject(currentProjectId, {
            videoIds,
            videos: toProjectVideos(selectedVideos),
            videoCount: selectedVideos.length,
            totalDuration,
            thumbnail: selectedVideos[0]?.thumbnail,
          });
        } catch (error) {
          console.error('Auto-update project error:', error);
        }
      }
    };

    const debounce = setTimeout(() => {
      autoSaveProject();
    }, 1000);

    return () => clearTimeout(debounce);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVideos, currentProjectId, topic, user]);

  const executeMultiSearch = async (searchTopic: string, generateQueries: boolean) => {
    if (!searchTopic.trim()) return;

    try {
      if (user) {
        await addSearch(searchTopic);
      }
    } catch (err) {
      console.error('Error saving search history:', err);
    }

    if (generateQueries) {
      setIsGeneratingQueries(true);
      try {
        const response = await apiFetch('/api/generate-queries', {
          method: 'POST',
          body: JSON.stringify({ userInput: searchTopic }),
        });

        const data = await response.json();
        if (data.queries && Array.isArray(data.queries)) {
          const queries: GeneratedSearchQuery[] = data.queries;
          const groups: SearchResultGroup[] = queries.map(q => ({
            id: q.query,
            query: q.query,
            reason: q.reason || '',
            type: (q.type as 'direct' | 'foundational' | 'practical' | 'advanced') || 'direct',
            results: [],
            isLoading: true,
            isCollapsed: false,
            nextPageToken: undefined,
            sortBy: 'relevance' as const,
          }));
          
          setSearchResultGroups(groups);

          const settled = await Promise.allSettled(
            queries.map(q => performGroupSearch(q.query, q.query))
          );
          const allVideos = settled.flatMap(r => (r.status === 'fulfilled' ? r.value : []));
          await runSmartSelection(allVideos, searchTopic);
        } else {
          throw new Error('Invalid response format from generate-queries API');
        }
      } catch (err) {
        console.error('Query generation error:', err);
        setGlobalError('Failed to generate search queries');
      } finally {
        setIsGeneratingQueries(false);
      }
    } else {
      const newGroup: SearchResultGroup = {
        id: searchTopic,
        query: searchTopic,
        reason: 'Direct search',
        type: 'direct',
        results: [],
        isLoading: true,
        isCollapsed: false,
        nextPageToken: undefined,
        sortBy: 'relevance',
      };
      setSearchResultGroups([newGroup]);
      const videos = await performGroupSearch(newGroup.id, searchTopic);
      await runSmartSelection(videos, searchTopic);
    }
  };

  const performGroupSearch = async (
    groupId: string,
    query: string,
    pageToken?: string
  ): Promise<YouTubeVideo[]> => {
    try {
      const response = await apiFetch('/api/search', {
        method: 'POST',
        body: JSON.stringify({ query, pageToken }),
      });

      const result = await response.json();

      if (result.success) {
        const fetched: YouTubeVideo[] = result.data.videos;
        setSearchResultGroups(prev => prev.map(group => {
          if (group.id === groupId) {
            return {
              ...group,
              results: pageToken ? [...group.results, ...fetched] : fetched,
              nextPageToken: result.data.nextPageToken,
              isLoading: false,
              error: undefined,
            };
          }
          return group;
        }));
        return fetched;
      }
      return [];
    } catch (err) {
      setSearchResultGroups(prev => prev.map(group => {
        if (group.id === groupId) {
          return {
            ...group,
            isLoading: false,
            error: err instanceof Error ? err.message : 'Search failed',
          };
        }
        return group;
      }));
      return [];
    }
  };

  // Single smart-selection pass over the union of every group's results.
  // Previously each group raced to trigger its own pass through a stale-closure
  // guard, so only the first to return was ever curated.
  const runSmartSelection = async (videos: YouTubeVideo[], searchTopic: string) => {
    if (videos.length === 0) return;
    // The same video often ranks for several queries.
    const unique = Array.from(new Map(videos.map(v => [v.id, v])).values());

    setIsSmartSelecting(true);
    try {
      // 20 is what the AI layer analyses; sending more is wasted payload.
      await smartSelectVideos(unique.slice(0, 20), searchTopic);
    } finally {
      setIsSmartSelecting(false);
    }
  };

  const smartSelectVideos = async (videos: YouTubeVideo[], searchTopic: string) => {
    try {
      const response = await apiFetch('/api/smart-select', {
        method: 'POST',
        body: JSON.stringify({
          videos,
          topic: searchTopic,
          maxSelection: 3,
        }),
      });

      const data = await response.json();
      if (data.success && data.data.selectedVideos) {
        data.data.selectedVideos.forEach((video: YouTubeVideo) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const analysis = data.data.analyses.find((a: any) => a.videoId === video.id);
          addVideo(video, true, analysis?.reasoning, analysis?.relevanceScore, analysis?.qualityScore);
        });
      }
    } catch (err) {
      console.error('Smart selection error:', err);
    }
  };

  const loadRecommendations = async (searchTopic: string) => {
    try {
      const response = await apiFetch('/api/recommendations', {
        method: 'POST',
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
    setShowSuggestions(false);
    if (searchInputRef.current) {
      searchInputRef.current.blur();
    }
    
    if (searchQuery.trim()) {
      setTopic(searchQuery);
      executeMultiSearch(searchQuery, false);
    }
  };

  const handleRecommendationClick = (query: string) => {
    setSearchQuery(query);
    setTopic(query);
    executeMultiSearch(query, false);
  };

  const handleLoadMore = (groupId: string) => {
    const group = searchResultGroups.find(g => g.id === groupId);
    if (group && group.nextPageToken) {
      setSearchResultGroups(prev => prev.map(g => 
        g.id === groupId ? { ...g, isLoading: true } : g
      ));
      performGroupSearch(groupId, group.query, group.nextPageToken);
    }
  };

  const handleSort = (groupId: string, sortBy: 'relevance' | 'date' | 'views' | 'duration') => {
    setSearchResultGroups(prev => prev.map(g => 
      g.id === groupId ? { ...g, sortBy } : g
    ));
  };

  const handleToggleCollapse = (groupId: string) => {
    setSearchResultGroups(prev => prev.map(g => 
      g.id === groupId ? { ...g, isCollapsed: !g.isCollapsed } : g
    ));
  };

  return (
    <div className="space-y-6">
      {/* Selected Videos Section */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-yellow-500" strokeWidth={1.5} />
            Selected Videos ({selectedVideos.length})
            <button 
              title="Add video manually" 
              className="ml-2 text-sm p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              onClick={() => setIsAddVideoDialogOpen(true)}
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </h2>
          {selectedVideos.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => selectedVideos.forEach(v => removeVideo(v.id))}
              className="gap-2 text-destructive"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
              Clear All
            </Button>
          )}
        </div>
        {selectedVideos.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {selectedVideos.map((video) => (
              <VideoCard
                key={video.id}
                video={video}
                isSelected={true}
                onRemove={() => removeVideo(video.id)}
                showAIBadge={video.isAiSelected}
                aiReason={video.selectionReason}
                relevanceScore={video.relevanceScore}
                qualityScore={video.qualityScore}
                hasTranscript={hasTranscript(video.id)}
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            <p className="text-sm">No videos selected yet. Click the + button above to add videos manually or search below to find videos.</p>
          </div>
        )}
      </Card>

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
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" strokeWidth={1.5} />
            <Input
              ref={searchInputRef}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim().length > 0) {
                  setShowSuggestions(true);
                } else {
                  setShowSuggestions(false);
                }
              }}
              placeholder="What do you want to learn about?"
              className="pl-10"
            />
            <SearchSuggestions
              query={searchQuery}
              onSelect={(suggestion) => {
                setSearchQuery(suggestion);
                setShowSuggestions(false);
                setTimeout(() => {
                  const form = document.querySelector('form');
                  if (form) {
                    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
                  }
                }, 100);
              }}
              isVisible={showSuggestions}
              onVisibilityChange={setShowSuggestions}
            />
          </div>
          <Button type="submit" disabled={isGeneratingQueries}>
            {isGeneratingQueries ? 'Generating...' : 'Search'}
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
      {/* Anonymous users get no project auto-save, so say so rather than
          letting the work quietly evaporate on refresh. */}
      {!user && selectedVideos.length > 0 && (
        <Card className="p-4 bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" strokeWidth={1.5} />
              <div className="text-sm">
                <p className="font-medium text-amber-900 dark:text-amber-200">
                  You&apos;re not signed in &mdash; this selection isn&apos;t being saved
                </p>
                <p className="text-amber-800/80 dark:text-amber-200/70">
                  Refreshing or closing this tab will lose it. Sign in to save it as a project.
                </p>
              </div>
            </div>
            <LoginButton />
          </div>
        </Card>
      )}

      {isSmartSelecting && (
        <Card className="p-4 bg-yellow-50 dark:bg-yellow-950/20 border-yellow-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-yellow-600 animate-pulse" />
            <span className="text-sm font-medium">AI is analyzing videos and making smart selections...</span>
          </div>
        </Card>
      )}

      {/* Global Error Message */}
      {globalError && (
        <Card className="p-4 bg-destructive/10 border-destructive/20">
          <p className="text-destructive text-sm">{globalError}</p>
        </Card>
      )}

      {/* Generating Queries Status */}
      {isGeneratingQueries && (
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary animate-pulse" />
            <span className="text-sm font-medium">Generating smart search queries...</span>
          </div>
        </Card>
      )}

      {/* Search Result Groups */}
      {searchResultGroups.length > 0 && (
        <div className="space-y-6">
          {searchResultGroups.map((group) => (
            <SearchResultCard
              key={group.id}
              group={group}
              onLoadMore={handleLoadMore}
              onSort={handleSort}
              onToggleCollapse={handleToggleCollapse}
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isGeneratingQueries && searchResultGroups.length === 0 && topic && (
        <Card className="p-8">
          <p className="text-center text-muted-foreground">
            Start searching to find videos
          </p>
        </Card>
      )}

      {/* Add Video Dialog */}
      <AddVideoDialog
        open={isAddVideoDialogOpen}
        onOpenChange={setIsAddVideoDialogOpen}
        onAddVideo={(video) => addVideo(video)}
      />
    </div>
  );
}
