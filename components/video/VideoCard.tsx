'use client';

import { YouTubeVideo } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, ExternalLink, Clock, Eye, X, Calendar } from 'lucide-react';
import Image from 'next/image';
import { formatRelativeTime } from '@/lib/utils/dateUtils';

interface VideoCardProps {
  video: YouTubeVideo;
  isSelected?: boolean;
  onSelect?: () => void;
  onRemove?: () => void;
  showAIBadge?: boolean;
  aiReason?: string;
}

export function VideoCard({
  video,
  isSelected = false,
  onSelect,
  onRemove,
  showAIBadge = false,
  aiReason,
}: VideoCardProps) {
  const formatViews = (views: number) => {
    if (views >= 1000000) {
      return `${(views / 1000000).toFixed(1)}M views`;
    }
    if (views >= 1000) {
      return `${(views / 1000).toFixed(1)}K views`;
    }
    return `${views} views`;
  };

  return (
    <Card className="overflow-hidden hover:shadow-lg transition-shadow">
      <div className="relative aspect-video w-full bg-muted">
        <Image
          src={video.thumbnail}
          alt={video.title}
          fill
          className="object-cover"
        />
        <div className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-2 py-1 rounded">
          {video.duration}
        </div>
        {showAIBadge && (
          <Badge className="absolute top-2 left-2 bg-yellow-500 text-black">
            ✨ AI Selected
          </Badge>
        )}
      </div>

      <CardHeader className="p-4">
        <CardTitle className="line-clamp-2 text-base">{video.title}</CardTitle>
        <CardDescription className="flex items-center gap-2 text-sm">
          <span>{video.channelName}</span>
        </CardDescription>
      </CardHeader>

      <CardContent className="p-4 pt-0 space-y-3">
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            <Eye className="w-3 h-3" />
            <span>{formatViews(video.viewCount)}</span>
          </div>
          <div className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{video.duration}</span>
          </div>
          <div className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{formatRelativeTime(video.publishedAt)}</span>
          </div>
        </div>

        {aiReason && (
          <p className="text-xs text-muted-foreground italic line-clamp-2">
            {aiReason}
          </p>
        )}

        <div className="flex gap-2">
          {!isSelected && onSelect && (
            <Button onClick={onSelect} className="flex-1" size="sm">
              <Plus className="w-4 h-4 mr-1" />
              Add
            </Button>
          )}
          {isSelected && onRemove && (
            <Button 
              onClick={onRemove} 
              variant="destructive" 
              className="flex-1 hover:bg-destructive/80" 
              size="sm"
              title="Click to remove from selection"
            >
              <X className="w-4 h-4 mr-1" />
              Remove
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.open(video.url, '_blank')}
          >
            <ExternalLink className="w-4 h-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
