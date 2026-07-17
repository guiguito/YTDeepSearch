'use client';

import { useState, useRef } from 'react';
import { YouTubeVideo } from '@/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, ExternalLink, Clock, Eye, X, Calendar, Play, AlertCircle, Sparkles, TrendingUp, Target } from 'lucide-react';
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
  relevanceScore?: number;
  qualityScore?: number;
  hasTranscript?: boolean;
}

export function VideoCard({
  video,
  isSelected = false,
  onSelect,
  onRemove,
  showAIBadge = false,
  aiReason,
  relevanceScore,
  qualityScore,
  hasTranscript = true,
}: VideoCardProps) {
  const [showPreview, setShowPreview] = useState(false);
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

  return (
    <>
      <Card 
        ref={cardRef}
        className={`group overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-md p-0 gap-0 ${
          !hasTranscript && isSelected ? 'opacity-60 bg-muted' : ''
        } ${isSelected ? 'border-primary/70 ring-1 ring-primary/20' : ''}`}
      >
      <div className="relative aspect-video w-full bg-muted group">
        <Image
          src={video.thumbnail}
          alt={video.title}
          fill
          className="object-cover"
        />
        {/* Play button overlay */}
        <button
          onClick={() => setShowPreview(true)}
          className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity"
          title="Preview video"
        >
          <div className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 flex items-center justify-center transition-colors">
            <Play className="w-8 h-8 text-white ml-1" fill="white" strokeWidth={1.5} />
          </div>
        </button>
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
            <Clock className="w-3 h-3" strokeWidth={1.5} />
            <span>{video.duration}</span>
          </div>
          <div className="flex items-center gap-1">
            <Eye className="w-3 h-3" strokeWidth={1.5} />
            <span>{formatViews(video.viewCount)}</span>
          </div>
          <div className="flex items-center gap-1">
            <Calendar className="w-3 h-3" strokeWidth={1.5} />
            <span>{formatRelativeTime(video.publishedAt)}</span>
          </div>
        </div>

        {aiReason && (
          <div className="space-y-1.5">
            {/* Score Indicators */}
            {(relevanceScore !== undefined || qualityScore !== undefined) && (
              <div className="flex items-center gap-2 text-[10px]">
                {relevanceScore !== undefined && (
                  <div className="flex items-center gap-1" title="Topic Relevance Score">
                    <Target className="w-3 h-3 text-blue-500" strokeWidth={1.5} />
                    <span className="font-medium text-blue-600 dark:text-blue-400">{relevanceScore}</span>
                  </div>
                )}
                {qualityScore !== undefined && (
                  <div className="flex items-center gap-1" title="Content Quality Score">
                    <TrendingUp className="w-3 h-3 text-green-500" strokeWidth={1.5} />
                    <span className="font-medium text-green-600 dark:text-green-400">{qualityScore}</span>
                  </div>
                )}
              </div>
            )}
            
            {/* AI Reasoning */}
            <div className="bg-gradient-to-r from-yellow-50 to-amber-50 dark:from-yellow-950/30 dark:to-amber-950/30 border border-yellow-200 dark:border-yellow-800 rounded-md p-2">
              <div className="flex items-start gap-1.5">
                <Sparkles className="w-3 h-3 text-yellow-600 dark:text-yellow-400 mt-0.5 flex-shrink-0" strokeWidth={1.5} />
                <p className="text-[11px] text-yellow-900 dark:text-yellow-100 leading-relaxed">
                  {aiReason}
                </p>
              </div>
            </div>
          </div>
        )}

        {!hasTranscript && isSelected && (
          <div className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-500 bg-amber-50 dark:bg-amber-950/30 px-2 py-1 rounded">
            <AlertCircle className="w-3 h-3" strokeWidth={1.5} />
            <span className="font-medium">Transcript not available</span>
          </div>
        )}

        <div className="flex gap-1.5">
          {!isSelected && onSelect && (
            <Button onClick={onSelect} className="flex-1 h-8 text-xs" size="sm">
              <Plus className="w-3 h-3 mr-1" strokeWidth={1.5} />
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
              <X className="w-3 h-3 mr-1" strokeWidth={1.5} />
              Remove
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2"
            onClick={() => window.open(video.url, '_blank')}
          >
            <ExternalLink className="w-3 h-3" strokeWidth={1.5} />
          </Button>
        </div>
      </CardContent>
    </Card>
    
    {/* Video Preview - Click to open */}
    <VideoPreview
      videoId={video.id}
      isVisible={showPreview}
      onClose={() => setShowPreview(false)}
    />
    </>
  );
}
