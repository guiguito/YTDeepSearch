'use client';

import { useState, useRef, useEffect } from 'react';
import { YouTubeVideo } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, ExternalLink, Clock, Eye, X, Calendar } from 'lucide-react';
import Image from 'next/image';
import { formatRelativeTime } from '@/lib/utils/dateUtils';
import { VideoPreview } from './VideoPreview';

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
  const [showPreview, setShowPreview] = useState(false);
  const [hoverTimeout, setHoverTimeout] = useState<NodeJS.Timeout | null>(null);
  const cardRef = useRef<HTMLDivElement>(null!);

  const formatViews = (views: number) => {
    if (views >= 1000000) {
      return `${(views / 1000000).toFixed(1)}M views`;
    }
    if (views >= 1000) {
      return `${(views / 1000).toFixed(1)}K views`;
    }
    return `${views} views`;
  };

  const handleMouseEnter = () => {
    // Show preview after 500ms of hovering
    const timeout = setTimeout(() => {
      setShowPreview(true);
    }, 500);
    setHoverTimeout(timeout);
  };

  const handleMouseLeave = () => {
    // Cancel timeout if user leaves before preview shows
    if (hoverTimeout) {
      clearTimeout(hoverTimeout);
      setHoverTimeout(null);
    }
    // Don't immediately close preview - give user time to move mouse into it
    // The preview itself will handle closing when mouse leaves both card and preview
  };

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (hoverTimeout) {
        clearTimeout(hoverTimeout);
      }
    };
  }, [hoverTimeout]);

  return (
    <>
      <Card 
        ref={cardRef}
        className="overflow-hidden hover:shadow-md transition-shadow"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
      <div className="relative aspect-video w-full bg-muted">
        <Image
          src={video.thumbnail}
          alt={video.title}
          fill
          className="object-cover"
        />
        <div className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded">
          {video.duration}
        </div>
        {showAIBadge && (
          <Badge className="absolute top-1 left-1 text-[10px] bg-yellow-500 text-black py-0 px-1.5">
            ✨ AI
          </Badge>
        )}
      </div>

      <CardHeader className="p-3 pb-2">
        <CardTitle className="line-clamp-2 text-sm leading-tight">{video.title}</CardTitle>
        <CardDescription className="text-xs mt-1">
          {video.channelName}
        </CardDescription>
      </CardHeader>

      <CardContent className="p-3 pt-0 space-y-2">
        <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
          <div className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>{video.duration}</span>
          </div>
          <div className="flex items-center gap-1">
            <Eye className="w-3 h-3" />
            <span>{formatViews(video.viewCount)}</span>
          </div>
          <div className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{formatRelativeTime(video.publishedAt)}</span>
          </div>
        </div>

        {aiReason && (
          <p className="text-[10px] text-muted-foreground italic line-clamp-2">
            {aiReason}
          </p>
        )}

        <div className="flex gap-1.5">
          {!isSelected && onSelect && (
            <Button onClick={onSelect} className="flex-1 h-8 text-xs" size="sm">
              <Plus className="w-3 h-3 mr-1" />
              Add
            </Button>
          )}
          {isSelected && onRemove && (
            <Button 
              onClick={onRemove} 
              variant="destructive" 
              className="flex-1 h-8 text-xs hover:bg-destructive/80" 
              size="sm"
              title="Click to remove from selection"
            >
              <X className="w-3 h-3 mr-1" />
              Remove
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2"
            onClick={() => window.open(video.url, '_blank')}
          >
            <ExternalLink className="w-3 h-3" />
          </Button>
        </div>
      </CardContent>
    </Card>
    
    {/* Video Preview on Hover */}
    <VideoPreview
      videoId={video.id}
      isVisible={showPreview}
      onClose={() => setShowPreview(false)}
      anchorRef={cardRef}
      onMouseEnter={() => {
        // Keep preview open when mouse is over it
        if (hoverTimeout) {
          clearTimeout(hoverTimeout);
          setHoverTimeout(null);
        }
      }}
    />
    </>
  );
}
