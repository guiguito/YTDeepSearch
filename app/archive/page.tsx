'use client';

import { useState, useMemo, Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Header } from '@/components/Header';
import { ContentCard } from '@/components/archive/ContentCard';
import { useGeneratedContent } from '@/hooks/useGeneratedContent';
import { GeneratedContent } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  FileText,
  Search,
  Filter,
  Sparkles,
  SortAsc,
  SortDesc,
  Calendar,
} from 'lucide-react';
import { CitedMarkdown } from '@/components/content/CitedMarkdown';
import { resolveContentType, coarseTypeLabel } from '@/lib/ai/contentTypes';
import { toast } from 'sonner';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';

function ArchivePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');
  const contentId = searchParams.get('contentId');
  const { contents, deleteContent, loading } = useGeneratedContent();
  
  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');
  
  // Modal state
  const [viewingContent, setViewingContent] = useState<GeneratedContent | null>(null);

  // Get unique content types from saved content
  const availableTypes = useMemo(() => {
    const types = new Set(contents.map(c => c.type));
    return Array.from(types);
  }, [contents]);

  // Filter and sort content
  const filteredAndSortedContent = useMemo(() => {
    let filtered = contents;

    // Project filter (if coming from a specific project)
    if (projectId) {
      filtered = filtered.filter(c => c.projectId === projectId);
    }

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
  }, [contents, searchQuery, selectedType, sortBy, projectId]);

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

  // Deep link from Home's "Recent Content" cards: /archive?contentId=<id>
  useEffect(() => {
    if (!contentId || loading) return;
    const match = contents.find((c) => c.id === contentId);
    if (match) setViewingContent(match);
  }, [contentId, contents, loading]);
  
  const handleEdit = (content: GeneratedContent) => {
    // Navigate to workspace with the project and content ID for editing
    if (content.projectId) {
      router.push(`/workspace?tab=write&editContentId=${content.id}`);
    } else {
      // If no project, just go to write tab
      router.push(`/workspace?tab=write&editContentId=${content.id}`);
    }
  };

  // Get stats
  const stats = {
    total: contents.length,
    thisWeek: contents.filter(
      c => new Date(c.createdAt).getTime() > Date.now() - 7 * 24 * 60 * 60 * 1000
    ).length,
    types: availableTypes.length,
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <Header />

      {/* Top Bar */}
      <div className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-16 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3">
          {/* Breadcrumbs */}
          <div className="mb-3">
            <Breadcrumbs
              items={[
                { label: 'Home', href: '/' },
                projectId
                  ? { label: 'Projects', href: '/projects' }
                  : { label: 'Content Created' },
                projectId ? { label: 'Content' } : undefined,
              ].filter(Boolean) as { label: string; href?: string }[]}
            />
          </div>
          
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-extrabold tracking-tight flex items-center gap-2">
                <FileText className="w-6 h-6" strokeWidth={1.5} />
                {projectId ? 'Project Content' : 'Content Created'}
              </h1>
              <p className="text-sm text-muted-foreground">
                {projectId ? (
                  `${filteredAndSortedContent.length} item${filteredAndSortedContent.length !== 1 ? 's' : ''} for this project`
                ) : (
                  `${stats.total} saved item${stats.total !== 1 ? 's' : ''} • ${stats.thisWeek} this week`
                )}
              </p>
            </div>
            
            <Button onClick={() => router.push('/workspace?tab=write')} className="gap-2">
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
              Generate New
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Search and Filters */}
        <Card className="p-6 mb-6">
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

          {/* Active Filters Display */}
          {(searchQuery || selectedType !== 'all') && (
            <div className="flex items-center gap-2 mt-4 pt-4 border-t">
              <span className="text-sm text-muted-foreground">Active filters:</span>
              {searchQuery && (
                <Badge variant="secondary" className="gap-1">
                  Search: &quot;{searchQuery}&quot;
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
                  Type: {coarseTypeLabel(selectedType)}
                  <button
                    onClick={() => setSelectedType('all')}
                    className="ml-1 hover:text-destructive"
                  >
                    ×
                  </button>
                </Badge>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedType('all');
                }}
                className="ml-auto text-xs"
              >
                Clear All
              </Button>
            </div>
          )}
        </Card>

        {/* Content Grid */}
        {loading ? (
          <div className="text-center py-12">
            <Sparkles className="w-12 h-12 mx-auto text-primary animate-pulse mb-4" strokeWidth={1.5} />
            <p className="text-muted-foreground">Loading your archive...</p>
          </div>
        ) : filteredAndSortedContent.length === 0 ? (
          <Card className="p-12 text-center">
            {contents.length === 0 ? (
              <>
                <FileText className="w-16 h-16 mx-auto text-muted-foreground mb-4" strokeWidth={1.5} />
                <h2 className="text-2xl font-semibold tracking-tight mb-2">Your Archive is Empty</h2>
                <p className="text-muted-foreground mb-6">
                  Start generating content and save it here for later access
                </p>
                <Button onClick={() => router.push('/workspace?tab=write')} className="gap-2">
                  <Sparkles className="w-4 h-4" />
                  Generate Your First Content
                </Button>
              </>
            ) : (
              <>
                <FileText className="w-16 h-16 mx-auto text-muted-foreground mb-4" strokeWidth={1.5} />
                <h2 className="text-xl font-semibold tracking-tight mb-2">No Results Found</h2>
                <p className="text-muted-foreground mb-4">
                  Try adjusting your search or filters
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedType('all');
                  }}
                >
                  Clear Filters
                </Button>
              </>
            )}
          </Card>
        ) : (
          <>
            <div className="mb-4 text-sm text-muted-foreground">
              Showing {filteredAndSortedContent.length} of {contents.length} item
              {contents.length !== 1 ? 's' : ''}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredAndSortedContent.map(content => (
                <ContentCard
                  key={content.id}
                  content={content}
                  onDelete={handleDelete}
                  onView={handleView}
                  onEdit={handleEdit}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* View Content Modal */}
      <Dialog open={!!viewingContent} onOpenChange={() => setViewingContent(null)}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          {viewingContent && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span className="text-2xl">
                    {resolveContentType(viewingContent)?.icon || '📄'}
                  </span>
                  {viewingContent.title}
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4">
                {/* Metadata */}
                <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                  {viewingContent.topic && (
                    <Badge variant="secondary">{viewingContent.topic}</Badge>
                  )}
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" strokeWidth={1.5} />
                    {new Date(viewingContent.createdAt).toLocaleDateString()}
                  </span>
                </div>

                {/* Content */}
                <div className="prose prose-slate max-w-none dark:prose-invert">
                  <CitedMarkdown
                    content={viewingContent.content}
                    sources={viewingContent.sources ?? viewingContent.videoIds.map((id: string) => ({ videoId: id }))}
                    showLegend={!!viewingContent.sources?.length}
                  />
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ArchivePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
        <div className="text-center space-y-4">
          <Sparkles className="w-12 h-12 mx-auto text-primary animate-pulse" strokeWidth={1.5} />
          <p className="text-muted-foreground">Loading archive...</p>
        </div>
      </div>
    }>
      <ArchivePageContent />
    </Suspense>
  );
}
