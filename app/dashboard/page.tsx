'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState, useRef, Suspense } from 'react';
import { useApp } from '@/lib/context/AppContext';
import { useProjects } from '@/hooks/useProjects';
import { useSearchHistory } from '@/hooks/useSearchHistory';
import { useAuth } from '@/lib/context/AuthContext';
import { toast } from 'sonner';
import { Header } from '@/components/Header';
import { YouTubeVideo, YouTubeSearchResult, SearchRecommendation, SearchResultGroup } from '@/types';
import { VideoCard } from '@/components/video/VideoCard';
import SearchResultCard from '@/components/SearchResultCard';
import { AddVideoDialog } from '@/components/AddVideoDialog';
import { SearchSuggestions } from '@/components/SearchSuggestions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Search, Sparkles, FileText, MessageSquare, Trash2, Plus, Save, MoreVertical } from 'lucide-react';
import { ContextTracker } from '@/components/ui/context-tracker';
import { GeneratedSearchQuery } from '@/lib/ai/search-queries';
import { SaveProjectDialog } from '@/components/projects/SaveProjectDialog';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

function DashboardContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const topicParam = searchParams.get('topic') || '';
  const timestampParam = searchParams.get('t') || '';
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
    clearAll,
    totalTokens,
    isLoadingTranscripts,
    fetchAllTranscripts,
    currentProjectId,
    setCurrentProjectId,
    currentProjectName,
    setCurrentProjectName,
  } = useApp();
  
  const [searchQuery, setSearchQuery] = useState(topicParam);
  const [searchResultGroups, setSearchResultGroups] = useState<SearchResultGroup[]>([]);
  const [recommendations, setRecommendations] = useState<SearchRecommendation[]>([]);
  const [isGeneratingQueries, setIsGeneratingQueries] = useState(false);
  const [isSmartSelecting, setIsSmartSelecting] = useState(false);
  const [globalError, setGlobalError] = useState<string>();
  const [isAddVideoDialogOpen, setIsAddVideoDialogOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSaveProjectDialogOpen, setIsSaveProjectDialogOpen] = useState(false);
  const initializedRef = useRef(false);
  const lastTimestampRef = useRef<string>('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isSavingProject, setIsSavingProject] = useState(false);
  const isCreatingProjectRef = useRef(false);

  // Load project from URL if projectId is provided
  useEffect(() => {
    const loadProjectData = async () => {
      if (projectIdParam && !initializedRef.current) {
        initializedRef.current = true;
        clearAll();
        
        try {
          const project = await getProject(projectIdParam);
          if (project) {
            setCurrentProjectId(project.id);
            setCurrentProjectName(project.name);
            setTopic(project.topic);
            setSearchQuery(project.topic);
            
            // Load videos from the project
            // We'll need to fetch video details from YouTube API
            const videoDetailsResponse = await fetch('/api/videos/details', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ videoIds: project.videoIds }),
            });
            
            const videoDetailsData = await videoDetailsResponse.json();
            if (videoDetailsData.success && videoDetailsData.data) {
              videoDetailsData.data.forEach((video: YouTubeVideo) => {
                addVideo(video, false);
              });
            }
            
            // Optionally load search results
            loadRecommendations(project.topic);
          } else {
            setGlobalError('Project not found');
          }
        } catch (err) {
          console.error('Error loading project:', err);
          setGlobalError('Failed to load project');
        }
      }
    };
    
    loadProjectData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectIdParam]);

  // Handle initialization from URL parameters
  useEffect(() => {
    // Prevent double execution in React StrictMode or from multiple renders
    if (topicParam && timestampParam && timestampParam !== lastTimestampRef.current) {
      // This is a NEW search session from main page (has timestamp)
      lastTimestampRef.current = timestampParam;
      initializedRef.current = true;
      
      clearAll();
      setSearchResultGroups([]);
      setRecommendations([]);
      setGlobalError(undefined);
      // Clear project ID since this is a new search
      setCurrentProjectId(null);
      setCurrentProjectName('');
      isCreatingProjectRef.current = false; // Reset for new search
      
      // Use setTimeout to ensure state is cleared before setting new values
      setTimeout(() => {
        setTopic(topicParam);
        setSearchQuery(topicParam);
        executeMultiSearch(topicParam, true);
        loadRecommendations(topicParam);
      }, 0);
    } else if (topicParam && !initializedRef.current && searchResultGroups.length === 0 && !projectIdParam) {
      // Fallback for direct navigation without timestamp (only if not loading a project)
      initializedRef.current = true;
      clearAll();
      setTimeout(() => {
        setTopic(topicParam);
        setSearchQuery(topicParam);
        executeMultiSearch(topicParam, true);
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

  // Auto-save project when videos are selected (only if no current project)
  useEffect(() => {
    const autoSaveProject = async () => {
      console.log('Auto-save check:', {
        videosLength: selectedVideos.length,
        currentProjectId,
        topic,
        isLoggedIn: !!user,
      });
      
      if (selectedVideos.length > 0 && !currentProjectId && topic && user && !isCreatingProjectRef.current) {
        // Videos selected and no project yet - auto-create project
        console.log('Creating auto-save project...');
        isCreatingProjectRef.current = true;
        try {
          const videoIds = selectedVideos.map(v => v.id);
          const totalDuration = selectedVideos.reduce((sum, v) => {
            const parts = v.duration.split(':').map(Number);
            let seconds = 0;
            if (parts.length === 3) {
              seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
            } else if (parts.length === 2) {
              seconds = parts[0] * 60 + parts[1];
            } else {
              seconds = parts[0];
            }
            return sum + seconds;
          }, 0);

          const projectId = await createProject({
            name: topic,
            topic,
            videoIds,
            videoCount: selectedVideos.length,
            totalDuration,
            thumbnail: selectedVideos[0]?.thumbnail,
          });

          if (projectId) {
            console.log('Project created successfully:', projectId);
            setCurrentProjectId(projectId);
            setCurrentProjectName(topic);
            toast.success('Project created automatically');
          } else {
            console.error('Project creation returned null');
            isCreatingProjectRef.current = false; // Reset on failure
            if (!user) {
              toast.error('Please log in to save projects');
            }
          }
        } catch (error) {
          console.error('Auto-save project error:', error);
          isCreatingProjectRef.current = false; // Reset on error
          toast.error('Failed to create project');
        }
      }
    };
    
    autoSaveProject();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVideos.length, currentProjectId, topic, user]);

  // Ensure suggestions are hidden on initial load
  useEffect(() => {
    if (topicParam) {
      setShowSuggestions(false);
      // Blur the input to ensure it's not focused
      const timer = setTimeout(() => {
        if (searchInputRef.current) {
          searchInputRef.current.blur();
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [topicParam]);

  // Execute multi-query search based on user input
  const executeMultiSearch = async (userInput: string, isInitial: boolean = false) => {
    if (!userInput.trim()) return;

    // For follow-up searches, do direct search only (no AI query generation)
    if (!isInitial) {
      const directGroup: SearchResultGroup = {
        id: `${Date.now()}`,
        query: userInput,
        reason: 'Follow-up search',
        type: 'direct',
        results: [],
        sortBy: 'relevance',
        isLoading: true,
        isCollapsed: false,
        nextPageToken: undefined,
        error: undefined,
      };

      setSearchResultGroups(prev => [directGroup, ...prev]);
      performGroupSearch(directGroup.id, userInput);
      return;
    }

    // For initial search, use AI to generate queries
    setIsGeneratingQueries(true);
    setGlobalError(undefined);

    try {
      // Step 1: Generate search queries using AI
      const queriesResponse = await fetch('/api/generate-queries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userInput }),
      });

      const queriesData = await queriesResponse.json();
      if (!queriesData.queries || queriesData.queries.length === 0) {
        throw new Error('Failed to generate search queries');
      }

      const generatedQueries: GeneratedSearchQuery[] = queriesData.queries;

      // Step 2: Create search result groups and start searching
      const newGroups: SearchResultGroup[] = generatedQueries.map((q, index) => ({
        id: `${Date.now()}-${index}`,
        query: q.query,
        reason: q.reason,
        type: q.type,
        results: [],
        sortBy: 'relevance',
        isLoading: true,
        isCollapsed: false,
        nextPageToken: undefined,
        error: undefined,
      }));

      // Add new groups at the top
      setSearchResultGroups(prev => [...newGroups, ...prev]);
      setIsGeneratingQueries(false);
      
      // Blur search input and hide suggestions when results start loading
      setShowSuggestions(false);
      if (searchInputRef.current) {
        searchInputRef.current.blur();
      }

      // Step 3: Execute searches for all groups in parallel
      newGroups.forEach((group) => {
        performGroupSearch(group.id, group.query);
      });
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to generate searches');
      console.error('Multi-search error:', err);
      setIsGeneratingQueries(false);
    }
  };

  // Perform search for a specific group
  const performGroupSearch = async (groupId: string, query: string, pageToken?: string) => {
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

      // Save successful search to history (only for non-paginated searches)
      if (!pageToken && result.videos.length > 0) {
        addSearch(query, result.videos.length).catch(err => 
          console.error('Error saving search history:', err)
        );
      }

      setSearchResultGroups(prev => prev.map(group => {
        if (group.id === groupId) {
          const newResults = pageToken ? [...group.results, ...result.videos] : result.videos;
          
          // Trigger smart selection for first group only, and only if no videos selected
          if (!pageToken && prev.indexOf(group) === 0 && selectedVideos.length === 0) {
            setTimeout(() => {
              smartSelectVideos(result.videos, query);
            }, 500);
          }

          return {
            ...group,
            results: newResults,
            nextPageToken: result.nextPageToken,
            isLoading: false,
            error: undefined,
          };
        }
        return group;
      }));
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
    
    // Immediately blur input and hide suggestions
    setShowSuggestions(false);
    if (searchInputRef.current) {
      searchInputRef.current.blur();
    }
    
    if (searchQuery.trim()) {
      setTopic(searchQuery);
      executeMultiSearch(searchQuery, false); // false = not initial, do direct search
    }
  };

  const handleRecommendationClick = (query: string) => {
    setSearchQuery(query);
    setTopic(query);
    executeMultiSearch(query, false); // false = not initial, do direct search
  };

  // Handle load more for a specific group
  const handleLoadMore = (groupId: string) => {
    const group = searchResultGroups.find(g => g.id === groupId);
    if (group && group.nextPageToken) {
      setSearchResultGroups(prev => prev.map(g => 
        g.id === groupId ? { ...g, isLoading: true } : g
      ));
      performGroupSearch(groupId, group.query, group.nextPageToken);
    }
  };

  // Handle sort change for a specific group
  const handleSort = (groupId: string, sortBy: 'relevance' | 'date' | 'views' | 'duration') => {
    setSearchResultGroups(prev => prev.map(g => 
      g.id === groupId ? { ...g, sortBy } : g
    ));
  };

  // Handle collapse/expand for a specific group
  const handleToggleCollapse = (groupId: string) => {
    setSearchResultGroups(prev => prev.map(g => 
      g.id === groupId ? { ...g, isCollapsed: !g.isCollapsed } : g
    ));
  };

  // Auto-save project without showing dialog
  const handleQuickSave = async () => {
    if (!currentProjectId || !currentProjectName || selectedVideos.length === 0) {
      return;
    }

    setIsSavingProject(true);
    
    try {
      const videoIds = selectedVideos.map(v => v.id);
      const totalDuration = selectedVideos.reduce((sum, v) => {
        const parts = v.duration.split(':').map(Number);
        let seconds = 0;
        if (parts.length === 3) {
          seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
        } else if (parts.length === 2) {
          seconds = parts[0] * 60 + parts[1];
        } else {
          seconds = parts[0];
        }
        return sum + seconds;
      }, 0);

      const success = await updateProject(currentProjectId, {
        videoIds,
        videoCount: selectedVideos.length,
        totalDuration,
        thumbnail: selectedVideos[0]?.thumbnail,
      });

      if (success) {
        toast.success('Project updated successfully');
      } else {
        toast.error('Failed to update project');
      }
    } catch (error) {
      console.error('Quick save error:', error);
      toast.error('Failed to update project');
    } finally {
      setIsSavingProject(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <Header />
      {/* Action Bar */}
      <div className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-16 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3">
          {/* Breadcrumbs */}
          <div className="mb-3">
            <Breadcrumbs
              items={[
                { label: 'Home', href: '/' },
                { label: currentProjectName || topic || 'Dashboard' },
              ]}
            />
          </div>
          
          {/* Project Info and Actions */}
          <div className="flex items-center justify-between">
            <div>
              {topic && (
                <>
                  <h2 className="text-lg font-semibold">{topic}</h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedVideos.length} video{selectedVideos.length !== 1 ? 's' : ''} selected
                  </p>
                </>
              )}
            </div>
            
            <div className="flex items-center gap-2">
              {/* Primary Action: Start Working */}
              <Button
                onClick={() => router.push('/create?tab=chat')}
                disabled={selectedVideos.length === 0}
                className="gap-2"
              >
                <MessageSquare className="w-4 h-4" />
                Start Working
                {selectedVideos.length > 0 && (
                  <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white/20 px-1.5 text-xs font-medium">
                    {selectedVideos.length}
                  </span>
                )}
              </Button>
              
              {/* Secondary Actions Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" disabled={selectedVideos.length === 0}>
                    <MoreVertical className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => router.push('/create?tab=generate')}
                    disabled={selectedVideos.length === 0}
                  >
                    <FileText className="w-4 h-4 mr-2" />
                    Generate Content
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      if (currentProjectId && currentProjectName) {
                        handleQuickSave();
                      } else {
                        setIsSaveProjectDialogOpen(true);
                      }
                    }}
                    disabled={selectedVideos.length === 0 || isSavingProject}
                  >
                    <Save className="w-4 h-4 mr-2" />
                    {isSavingProject ? 'Saving...' : (currentProjectId ? 'Update Project' : 'Save Project')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {/* Selected Videos Section - Always visible */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-yellow-500" />
              Selected Videos ({selectedVideos.length})
              <button 
                title="Add video manually" 
                className="ml-2 text-sm p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                onClick={() => setIsAddVideoDialogOpen(true)}
              >
                <Plus className="w-4 h-4" />
              </button>
            </h2>
            {selectedVideos.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => selectedVideos.forEach(v => removeVideo(v.id))}
                className="gap-2 text-destructive"
              >
                <Trash2 className="w-4 h-4" />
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
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground z-10" />
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  // Only show suggestions when user is actively typing
                  if (e.target.value.trim().length > 0) {
                    setShowSuggestions(true);
                  } else {
                    setShowSuggestions(false);
                  }
                }}
                onFocus={() => {
                  // Do nothing - only typing (onChange) shows suggestions
                }}
                placeholder="What do you want to learn about?"
                className="pl-10"
              />
              <SearchSuggestions
                query={searchQuery}
                onSelect={(suggestion) => {
                  setSearchQuery(suggestion);
                  setShowSuggestions(false);
                  // Auto-submit the form after selecting a suggestion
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
      </div>

      {/* Add Video Dialog */}
      <AddVideoDialog
        open={isAddVideoDialogOpen}
        onOpenChange={setIsAddVideoDialogOpen}
        onAddVideo={(video) => addVideo(video)}
      />

      {/* Save Project Dialog */}
      <SaveProjectDialog
        isOpen={isSaveProjectDialogOpen}
        onClose={() => setIsSaveProjectDialogOpen(false)}
        videos={selectedVideos}
        topic={topic}
        projectId={currentProjectId}
        projectName={currentProjectName}
        onSaved={(projectId, projectName) => {
          // Update current project ID and name after save
          setCurrentProjectId(projectId);
          setCurrentProjectName(projectName);
        }}
      />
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
