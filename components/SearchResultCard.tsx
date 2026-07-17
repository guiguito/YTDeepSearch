'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ChevronDown, ChevronUp, Target, Search as SearchIcon, BookOpen, GraduationCap } from 'lucide-react';
import { SearchResultGroup } from '@/types';
import { VideoCard } from '@/components/video/VideoCard';
import { useApp } from '@/lib/context/AppContext';

interface SearchResultCardProps {
  group: SearchResultGroup;
  onLoadMore: (groupId: string) => void;
  onSort: (groupId: string, sortBy: 'relevance' | 'date' | 'views' | 'duration') => void;
  onToggleCollapse: (groupId: string) => void;
}

// Type colors and icons
const typeConfig = {
  direct: {
    color: 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800',
    icon: SearchIcon,
    iconColor: 'text-blue-500',
    label: 'Direct Search',
  },
  foundational: {
    color: 'bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800',
    icon: BookOpen,
    iconColor: 'text-green-500',
    label: 'Foundational',
  },
  practical: {
    color: 'bg-orange-50 dark:bg-orange-950/20 border-orange-200 dark:border-orange-800',
    icon: Target,
    iconColor: 'text-orange-500',
    label: 'Practical',
  },
  advanced: {
    color: 'bg-purple-50 dark:bg-purple-950/20 border-purple-200 dark:border-purple-800',
    icon: GraduationCap,
    iconColor: 'text-purple-500',
    label: 'Advanced',
  },
};

export default function SearchResultCard({
  group,
  onLoadMore,
  onSort,
  onToggleCollapse,
}: SearchResultCardProps) {
  const { isVideoSelected, addVideo, removeVideo } = useApp();
  const config = typeConfig[group.type];
  const Icon = config.icon;

  // Helper function to convert duration string to seconds
  const durationToSeconds = (duration: string): number => {
    // Duration format: "HH:MM:SS" or "MM:SS" or "SS"
    const parts = duration.split(':').map(Number).reverse();
    let seconds = 0;
    if (parts[0]) seconds += parts[0]; // seconds
    if (parts[1]) seconds += parts[1] * 60; // minutes
    if (parts[2]) seconds += parts[2] * 3600; // hours
    return seconds;
  };

  // Sort results
  const sortedResults = [...group.results].sort((a, b) => {
    if (group.sortBy === 'date') {
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    } else if (group.sortBy === 'views') {
      return (b.viewCount || 0) - (a.viewCount || 0);
    } else if (group.sortBy === 'duration') {
      return durationToSeconds(b.duration) - durationToSeconds(a.duration);
    }
    return 0; // relevance - keep original order
  });

  return (
    <Card className={`p-4 transition-all hover:-translate-y-0.5 hover:shadow-md ${config.color}`}>
      {/* Card Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <Icon className={`w-5 h-5 ${config.iconColor}`} strokeWidth={1.5} />
            <span className={`text-xs font-medium px-2 py-1 rounded-full ${config.color}`}>
              {config.label}
            </span>
          </div>
          <h3 className="text-lg font-semibold">{group.query}</h3>
          <p className="text-sm text-muted-foreground mt-1">{group.reason}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onToggleCollapse(group.id)}
          className="ml-4"
        >
          {group.isCollapsed ? (
            <ChevronDown className="w-4 h-4" strokeWidth={1.5} />
          ) : (
            <ChevronUp className="w-4 h-4" strokeWidth={1.5} />
          )}
        </Button>
      </div>

      {/* Card Content */}
      {!group.isCollapsed && (
        <>
          {/* Sort Controls */}
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-muted-foreground">
              {group.results.length} video{group.results.length !== 1 ? 's' : ''} found
            </div>
            <div className="flex gap-2">
              <Button
                variant={group.sortBy === 'relevance' ? 'default' : 'outline'}
                size="sm"
                onClick={() => onSort(group.id, 'relevance')}
              >
                Relevance
              </Button>
              <Button
                variant={group.sortBy === 'date' ? 'default' : 'outline'}
                size="sm"
                onClick={() => onSort(group.id, 'date')}
              >
                Date
              </Button>
              <Button
                variant={group.sortBy === 'views' ? 'default' : 'outline'}
                size="sm"
                onClick={() => onSort(group.id, 'views')}
              >
                Views
              </Button>
              <Button
                variant={group.sortBy === 'duration' ? 'default' : 'outline'}
                size="sm"
                onClick={() => onSort(group.id, 'duration')}
              >
                Duration
              </Button>
            </div>
          </div>

          {/* Loading State */}
          {group.isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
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
          )}

          {/* Error State */}
          {group.error && (
            <Card className="p-4 bg-destructive/10 border-destructive/20">
              <p className="text-destructive text-sm">{group.error}</p>
            </Card>
          )}

          {/* Results Grid */}
          {!group.isLoading && sortedResults.length > 0 && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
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

              {/* Load More Button */}
              {group.nextPageToken && (
                <div className="mt-6 text-center">
                  <Button
                    onClick={() => onLoadMore(group.id)}
                    disabled={group.isLoading}
                    variant="outline"
                    size="lg"
                  >
                    {group.isLoading ? 'Loading...' : 'Load More Videos'}
                  </Button>
                </div>
              )}
            </>
          )}

          {/* Empty State */}
          {!group.isLoading && !group.error && sortedResults.length === 0 && (
            <Card className="p-8">
              <p className="text-center text-muted-foreground">
                No results found for this search.
              </p>
            </Card>
          )}
        </>
      )}

      {/* Collapsed State Summary */}
      {group.isCollapsed && (
        <div className="text-sm text-muted-foreground">
          {group.results.length} video{group.results.length !== 1 ? 's' : ''} • Click to expand
        </div>
      )}
    </Card>
  );
}
