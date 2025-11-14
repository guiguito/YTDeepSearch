'use client';

import Image from 'next/image';
import { useProjects } from '@/hooks/useProjects';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Clock, Video, FolderOpen } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface RecentProjectsProps {
  maxProjects?: number;
  onProjectSelect?: (projectId: string) => void;
}

export function RecentProjects({ maxProjects = 5, onProjectSelect }: RecentProjectsProps) {
  const { recentProjects, loading } = useProjects();
  const router = useRouter();

  const handleProjectClick = (projectId: string, topic: string) => {
    if (onProjectSelect) {
      onProjectSelect(projectId);
    } else {
      // Navigate to workspace with project ID
      router.push(`/workspace?projectId=${projectId}&topic=${encodeURIComponent(topic)}&tab=selection`);
    }
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <Card key={i} className="p-4">
            <Skeleton className="h-4 w-3/4 mb-2" />
            <Skeleton className="h-3 w-1/2" />
          </Card>
        ))}
      </div>
    );
  }

  if (recentProjects.length === 0) {
    return (
      <Card className="p-6 text-center border-dashed border-muted-foreground/30 bg-muted/40">
        <FolderOpen className="w-12 h-12 mx-auto mb-3 text-muted-foreground opacity-50" strokeWidth={1.5} />
        <p className="text-sm text-muted-foreground">No recent projects</p>
        <p className="text-xs text-muted-foreground mt-1">
          Your saved projects will appear here
        </p>
      </Card>
    );
  }

  const displayedProjects = recentProjects.slice(0, maxProjects);

  return (
    <div className="space-y-3">
      {displayedProjects.map((project) => (
        <Card
          key={project.id}
          className="group p-4 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-primary/60"
          onClick={() => handleProjectClick(project.id, project.topic)}
        >
          <div className="flex items-start gap-3">
            {project.thumbnail && (
              <Image
                src={project.thumbnail}
                alt={project.name}
                width={64}
                height={48}
                className="w-16 h-12 object-cover rounded flex-shrink-0"
              />
            )}
            <div className="flex-1 min-w-0">
              <h3 className="font-medium text-sm truncate mb-1">
                {project.name}
              </h3>
              {project.description && (
                <p className="text-xs text-muted-foreground truncate mb-2">
                  {project.description}
                </p>
              )}
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Video className="w-3 h-3" strokeWidth={1.5} />
                  {project.videoCount} video{project.videoCount !== 1 && 's'}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" strokeWidth={1.5} />
                  {formatDuration(project.totalDuration)}
                </span>
                <span>
                  {formatDate(project.lastAccessedAt)}
                </span>
              </div>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
