'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Header } from '@/components/Header';
import { useProjects } from '@/hooks/useProjects';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  FolderOpen,
  Search,
  ArrowLeft,
  Sparkles,
  SortAsc,
  SortDesc,
  Calendar,
  Video,
  Clock,
  Trash2,
  Plus,
  FileText,
} from 'lucide-react';
import Image from 'next/image';
import { toast } from 'sonner';

export default function ProjectsPage() {
  const router = useRouter();
  const { projects, loading, deleteProject } = useProjects();

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'oldest' | 'name'>('recent');

  // Filter and sort projects
  const filteredAndSortedProjects = useMemo(() => {
    let filtered = projects;

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        p =>
          p.name.toLowerCase().includes(query) ||
          p.topic.toLowerCase().includes(query) ||
          p.description?.toLowerCase().includes(query)
      );
    }

    // Sort
    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'recent':
          return b.lastAccessedAt - a.lastAccessedAt;
        case 'oldest':
          return a.createdAt - b.createdAt;
        case 'name':
          return a.name.localeCompare(b.name);
        default:
          return 0;
      }
    });

    return sorted;
  }, [projects, searchQuery, sortBy]);

  const handleDelete = async (projectId: string, projectName: string) => {
    if (!confirm(`Are you sure you want to delete "${projectName}"?`)) return;

    try {
      await deleteProject(projectId);
      toast.success('Project deleted successfully');
    } catch (error) {
      console.error('Error deleting project:', error);
      toast.error('Failed to delete project');
    }
  };

  const handleProjectClick = (projectId: string, topic: string) => {
    router.push(`/dashboard?projectId=${projectId}&topic=${encodeURIComponent(topic)}`);
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  // Get stats
  const stats = {
    total: projects.length,
    thisWeek: projects.filter(
      p => p.createdAt > Date.now() - 7 * 24 * 60 * 60 * 1000
    ).length,
    totalVideos: projects.reduce((sum, p) => sum + p.videoCount, 0),
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <Header />

      {/* Top Bar */}
      <div className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-16 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" onClick={() => router.push('/')} className="gap-2">
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
              <div>
                <h1 className="text-2xl font-bold flex items-center gap-2">
                  <FolderOpen className="w-6 h-6" />
                  All Projects
                </h1>
                <p className="text-sm text-muted-foreground">
                  {stats.total} project{stats.total !== 1 ? 's' : ''} • {stats.thisWeek} this
                  week • {stats.totalVideos} total videos
                </p>
              </div>
            </div>

            <Button onClick={() => router.push('/')} className="gap-2">
              <Plus className="w-4 h-4" />
              New Project
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Search and Sort */}
        <Card className="p-6 mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search projects..."
                className="pl-10"
              />
            </div>

            {/* Sort */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSortBy(prev => (prev === 'recent' ? 'oldest' : 'recent'))}
                className="p-2 hover:bg-accent rounded-md"
                title="Toggle sort order"
              >
                {sortBy === 'recent' ? (
                  <SortDesc className="w-4 h-4" />
                ) : (
                  <SortAsc className="w-4 h-4" />
                )}
              </button>
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as 'recent' | 'oldest' | 'name')}
                className="px-3 py-2 border rounded-md bg-background text-sm"
              >
                <option value="recent">Recent First</option>
                <option value="oldest">Oldest First</option>
                <option value="name">By Name</option>
              </select>
            </div>
          </div>

          {/* Active Search Display */}
          {searchQuery && (
            <div className="flex items-center gap-2 mt-4 pt-4 border-t">
              <span className="text-sm text-muted-foreground">Searching for:</span>
              <Badge variant="secondary" className="gap-1">
                &quot;{searchQuery}&quot;
                <button
                  onClick={() => setSearchQuery('')}
                  className="ml-1 hover:text-destructive"
                >
                  ×
                </button>
              </Badge>
            </div>
          )}
        </Card>

        {/* Projects Grid */}
        {loading ? (
          <div className="text-center py-12">
            <Sparkles className="w-12 h-12 mx-auto text-primary animate-pulse mb-4" />
            <p className="text-muted-foreground">Loading your projects...</p>
          </div>
        ) : filteredAndSortedProjects.length === 0 ? (
          <Card className="p-12 text-center">
            {projects.length === 0 ? (
              <>
                <FolderOpen className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                <h2 className="text-2xl font-bold mb-2">No Projects Yet</h2>
                <p className="text-muted-foreground mb-6">
                  Start by searching for videos and saving your first project
                </p>
                <Button onClick={() => router.push('/')} className="gap-2">
                  <Plus className="w-4 h-4" />
                  Create Your First Project
                </Button>
              </>
            ) : (
              <>
                <Search className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
                <h2 className="text-xl font-bold mb-2">No Results Found</h2>
                <p className="text-muted-foreground mb-4">
                  Try adjusting your search query
                </p>
                <Button variant="outline" onClick={() => setSearchQuery('')}>
                  Clear Search
                </Button>
              </>
            )}
          </Card>
        ) : (
          <>
            <div className="mb-4 text-sm text-muted-foreground">
              Showing {filteredAndSortedProjects.length} of {projects.length} project
              {projects.length !== 1 ? 's' : ''}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredAndSortedProjects.map(project => (
                <Card
                  key={project.id}
                  className="overflow-hidden hover:shadow-lg transition-shadow group"
                >
                  {/* Thumbnail */}
                  {project.thumbnail && (
                    <div
                      className="relative h-40 w-full cursor-pointer"
                      onClick={() => handleProjectClick(project.id, project.topic)}
                    >
                      <Image
                        src={project.thumbnail}
                        alt={project.name}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                      <div className="absolute bottom-3 left-3 right-3">
                        <h3 className="font-semibold text-white text-lg truncate">
                          {project.name}
                        </h3>
                      </div>
                    </div>
                  )}

                  {/* Content */}
                  <div className="p-4">
                    {!project.thumbnail && (
                      <h3
                        className="font-semibold text-lg mb-2 truncate cursor-pointer hover:text-primary"
                        onClick={() => handleProjectClick(project.id, project.topic)}
                      >
                        {project.name}
                      </h3>
                    )}

                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                      {project.description || project.topic}
                    </p>

                    {/* Stats */}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mb-3">
                      <span className="flex items-center gap-1">
                        <Video className="w-3 h-3" />
                        {project.videoCount} video{project.videoCount !== 1 ? 's' : ''}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDuration(project.totalDuration)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {formatDate(project.createdAt)}
                      </span>
                    </div>

                    {/* Tags */}
                    {project.tags && project.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mb-3">
                        {project.tags.slice(0, 3).map((tag, idx) => (
                          <Badge key={idx} variant="secondary" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-col gap-2 pt-3 border-t">
                      <div className="flex items-center gap-2">
                        <Button
                          onClick={() => handleProjectClick(project.id, project.topic)}
                          variant="default"
                          size="sm"
                          className="flex-1 gap-2"
                        >
                          Open Project
                        </Button>

                        <Button
                          onClick={() => handleDelete(project.id, project.name)}
                          variant="ghost"
                          size="sm"
                          className="gap-2 text-destructive hover:text-destructive"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                      
                      <Button
                        onClick={() => router.push(`/archive?projectId=${project.id}`)}
                        variant="outline"
                        size="sm"
                        className="w-full gap-2"
                      >
                        <FileText className="w-4 h-4" />
                        View Generated Content
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
