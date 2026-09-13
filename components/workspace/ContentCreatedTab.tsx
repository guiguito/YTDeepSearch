'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useGeneratedContent } from '@/hooks/useGeneratedContent';
import { GeneratedContent } from '@/types';
import { ContentCard } from '@/components/archive/ContentCard';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Search,
  Filter,
  SortAsc,
  SortDesc,
  FileText,
} from 'lucide-react';
import { CitedMarkdown } from '@/components/content/CitedMarkdown';
import { coarseTypeLabel } from '@/lib/ai/contentTypes';
import { toast } from 'sonner';
import Image from 'next/image';
import { useAuth } from '@/lib/context/AuthContext';

interface ContentCreatedTabProps {
  projectId: string;
}

export function ContentCreatedTab({ projectId }: ContentCreatedTabProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { contents, deleteContent, loading } = useGeneratedContent();
  
  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');
  
  // Modal state
  const [viewingContent, setViewingContent] = useState<GeneratedContent | null>(null);

  // Filter content by this project
  const projectContents = useMemo(() => {
    return contents.filter(c => c.projectId === projectId);
  }, [contents, projectId]);

  // Get unique content types from project content
  const availableTypes = useMemo(() => {
    const types = new Set(projectContents.map(c => c.type));
    return Array.from(types);
  }, [projectContents]);

  // Filter and sort content
  const filteredAndSortedContent = useMemo(() => {
    let filtered = projectContents;

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        c =>
          c.title.toLowerCase().includes(query) ||
          c.content.toLowerCase().includes(query) ||
          c.topic?.toLowerCase().includes(query)
      );
    }

    // Type filter
    if (selectedType !== 'all') {
      filtered = filtered.filter(c => c.type === selectedType);
    }

    // Sort
    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'oldest':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'title':
          return a.title.localeCompare(b.title);
        default:
          return 0;
      }
    });

    return sorted;
  }, [projectContents, searchQuery, selectedType, sortBy]);

  const handleDelete = async (id: string) => {
    try {
      await deleteContent(id);
      toast.success('Content deleted successfully');
      if (viewingContent?.id === id) {
        setViewingContent(null);
      }
    } catch (error) {
      console.error('Error deleting content:', error);
      toast.error('Failed to delete content');
    }
  };

  const handleView = (content: GeneratedContent) => {
    setViewingContent(content);
  };
  
  const handleEdit = (content: GeneratedContent) => {
    // Navigate to Write tab with content ID to open it for editing
    router.push(`/workspace?tab=write&editContentId=${content.id}`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center space-y-4">
          <FileText className="w-12 h-12 mx-auto text-muted-foreground animate-pulse" strokeWidth={1.5} />
          <p className="text-muted-foreground">Loading content...</p>
        </div>
      </div>
    );
  }

  if (projectContents.length === 0) {
    return (
      <Card className="p-12">
        <div className="text-center space-y-4">
          <FileText className="w-16 h-16 mx-auto text-muted-foreground" strokeWidth={1.5} />
          <h3 className="text-xl font-semibold tracking-tight">No Content Created Yet</h3>
          <p className="text-muted-foreground max-w-md mx-auto">
            Generate content in the Write tab to see it here. All content created for this project will appear in this list.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search and Filters */}
      <Card className="p-6">
        <div className="flex flex-col md:flex-row gap-4">
          {/* Search */}
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" strokeWidth={1.5} />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search content..."
              className="pl-10"
            />
          </div>

          {/* Type Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-muted-foreground" strokeWidth={1.5} />
            <select
              value={selectedType}
              onChange={e => setSelectedType(e.target.value)}
              className="px-3 py-2 border rounded-md bg-background text-sm"
            >
              <option value="all">All Types</option>
              {availableTypes.map(type => {
                const label = coarseTypeLabel(type);
                return (
                  <option key={type} value={type}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Sort */}
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                setSortBy(prev => (prev === 'newest' ? 'oldest' : 'newest'))
              }
              className="p-2 hover:bg-accent rounded-md"
              title="Toggle sort order"
            >
              {sortBy === 'newest' ? (
                <SortDesc className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <SortAsc className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as 'newest' | 'oldest' | 'title')}
              className="px-3 py-2 border rounded-md bg-background text-sm"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="title">By Title</option>
            </select>
          </div>
        </div>

        {/* Active Filters */}
        {(searchQuery || selectedType !== 'all') && (
          <div className="flex items-center gap-2 mt-4 pt-4 border-t">
            <span className="text-sm text-muted-foreground">Active filters:</span>
            {searchQuery && (
              <Badge variant="secondary" className="gap-1">
                &quot;{searchQuery}&quot;
                <button
                  onClick={() => setSearchQuery('')}
                  className="ml-1 hover:text-destructive"
                >
                  ×
                </button>
              </Badge>
            )}
            {selectedType !== 'all' && (
              <Badge variant="secondary" className="gap-1">
                {coarseTypeLabel(selectedType)}
                <button
                  onClick={() => setSelectedType('all')}
                  className="ml-1 hover:text-destructive"
                >
                  ×
                </button>
              </Badge>
            )}
          </div>
        )}
      </Card>

      {/* Results Count */}
      <div className="text-sm text-muted-foreground">
        {filteredAndSortedContent.length} item{filteredAndSortedContent.length !== 1 ? 's' : ''} found
      </div>

      {/* Content Grid */}
      {filteredAndSortedContent.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAndSortedContent.map(content => (
            <ContentCard
              key={content.id}
              content={content}
              onView={handleView}
              onDelete={handleDelete}
              onEdit={handleEdit}
            />
          ))}
        </div>
      ) : (
        <Card className="p-12">
          <div className="text-center space-y-4">
            <FileText className="w-12 h-12 mx-auto text-muted-foreground" strokeWidth={1.5} />
            <p className="text-muted-foreground">No content matches your filters</p>
          </div>
        </Card>
      )}

      {/* View Content Dialog */}
      {viewingContent && user && (
        <Dialog open={!!viewingContent} onOpenChange={() => setViewingContent(null)}>
          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{viewingContent.title}</DialogTitle>
            </DialogHeader>
            
            <div className="space-y-6">
              {/* Default Illustration */}
              {viewingContent.defaultIllustrationId && viewingContent.illustrations && viewingContent.illustrations.length > 0 && user && (
                (() => {
                  const defaultIllustration = viewingContent.illustrations.find(ill => ill.id === viewingContent.defaultIllustrationId) || viewingContent.illustrations[0];
                  return defaultIllustration ? (
                    <div className="relative w-full aspect-video rounded-lg overflow-hidden border">
                      <Image
                        src={defaultIllustration.url}
                        alt="Default illustration"
                        fill
                        className="object-cover"
                        priority
                      />
                    </div>
                  ) : null;
                })()
              )}

              {/* Content */}
              <div className="prose dark:prose-invert max-w-none">
                <CitedMarkdown
                    content={viewingContent.content}
                    sources={viewingContent.sources ?? viewingContent.videoIds.map((id: string) => ({ videoId: id }))}
                    showLegend={!!viewingContent.sources?.length}
                  />
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
