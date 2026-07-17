'use client';

import { useGeneratedContent } from '@/hooks/useGeneratedContent';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Clock, FileText, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { CONTENT_TYPES } from '@/lib/ai/contentTypes';

interface RecentContentProps {
  maxContent?: number;
}

export function RecentContent({ maxContent = 3 }: RecentContentProps) {
  const { contents, loading } = useGeneratedContent();
  const router = useRouter();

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

  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <Card key={i} className="p-4 rounded-xl border shadow-sm">
            <Skeleton className="h-4 w-3/4 mb-2" />
            <Skeleton className="h-3 w-1/2" />
          </Card>
        ))}
      </div>
    );
  }

  // Sort by creation date (newest first) and limit
  const recentContents = [...contents]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, maxContent);

  if (recentContents.length === 0) {
    return (
      <Card className="p-6 text-center rounded-xl border-dashed border-muted-foreground/30 bg-muted/40">
        <FileText className="w-12 h-12 mx-auto mb-3 text-muted-foreground opacity-50" strokeWidth={1.5} />
        <p className="text-sm text-muted-foreground">No content created yet</p>
        <p className="text-xs text-muted-foreground mt-1">
          Generate your first content from the workspace
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {recentContents.map((content) => {
        const contentType = CONTENT_TYPES.find(ct => ct.id === content.type);
        
        return (
          <Card
            key={content.id}
            className="group p-4 cursor-pointer transition-all hover:-translate-y-0.5 hover:shadow-md hover:border-primary/60"
            onClick={() => router.push(`/archive?contentId=${content.id}`)}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded flex items-center justify-center bg-primary/10 flex-shrink-0">
                <Sparkles className="w-5 h-5 text-primary" strokeWidth={1.5} />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-sm truncate mb-1">
                  {content.title}
                </h3>
                {content.topic && (
                  <p className="text-xs text-muted-foreground truncate mb-2">
                    {content.topic}
                  </p>
                )}
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  {contentType && (
                    <span className="flex items-center gap-1 bg-secondary px-2 py-0.5 rounded">
                      {contentType.icon} {contentType.name}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" strokeWidth={1.5} />
                    {formatDate(content.createdAt)}
                  </span>
                </div>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
