'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { YouTubeVideo } from '@/types';
import { Loader2, Check, X, ExternalLink, Eye, Clock, Calendar } from 'lucide-react';
import Image from 'next/image';
import { formatRelativeTime } from '@/lib/utils/dateUtils';

interface AddVideoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddVideo: (video: YouTubeVideo) => void;
}

export function AddVideoDialog({ open, onOpenChange, onAddVideo }: AddVideoDialogProps) {
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [video, setVideo] = useState<YouTubeVideo | null>(null);
  const [error, setError] = useState<string>();

  // Auto-fetch video when input changes (with debouncing)
  useEffect(() => {
    if (!input.trim()) {
      setVideo(null);
      setError(undefined);
      return;
    }

    // Debounce: wait 500ms after user stops typing
    const timeoutId = setTimeout(() => {
      handleFetchVideo();
    }, 500);

    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input]);

  const handleFetchVideo = async () => {
    if (!input.trim()) return;

    setIsLoading(true);
    setError(undefined);
    setVideo(null);

    try {
      const response = await fetch('/api/video-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: input.trim() }),
      });

      const data = await response.json();

      if (!data.success) {
        setError(data.error?.message || 'Failed to fetch video');
        return;
      }

      setVideo(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAdd = () => {
    if (video) {
      onAddVideo(video);
      handleClose();
    }
  };

  const handleClose = () => {
    setInput('');
    setVideo(null);
    setError(undefined);
    onOpenChange(false);
  };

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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Add Video Manually</DialogTitle>
          <DialogDescription>
            Enter a YouTube video URL or video ID to add it to your selection.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Input Field */}
          <div className="relative">
            <Input
              placeholder="Paste YouTube URL or video ID..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isLoading}
              className="flex-1 pr-10"
            />
            {isLoading && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" strokeWidth={1.5} />
              </div>
            )}
          </div>

          {/* Example formats */}
          <div className="text-xs text-muted-foreground space-y-1">
            <p>Supported formats:</p>
            <ul className="list-disc list-inside pl-2 space-y-0.5">
              <li>https://www.youtube.com/watch?v=dQw4w9WgXcQ</li>
              <li>https://youtu.be/dQw4w9WgXcQ</li>
              <li>dQw4w9WgXcQ</li>
            </ul>
          </div>

          {/* Error Message */}
          {error && (
            <Card className="p-4 bg-destructive/10 border-destructive/20">
              <div className="flex items-center gap-2 text-destructive text-sm">
                <X className="w-4 h-4" strokeWidth={1.5} />
                {error}
              </div>
            </Card>
          )}

          {/* Video Preview */}
          {video && (
            <Card className="overflow-hidden">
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
              </div>

              <div className="p-4 space-y-3">
                <div>
                  <h3 className="font-semibold line-clamp-2 mb-1">{video.title}</h3>
                  <p className="text-sm text-muted-foreground">{video.channelName}</p>
                </div>

                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                  <div className="flex items-center gap-1">
                    <Eye className="w-3 h-3" strokeWidth={1.5} />
                    <span>{formatViews(video.viewCount)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3" strokeWidth={1.5} />
                    <span>{video.duration}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="w-3 h-3" strokeWidth={1.5} />
                    <span>{formatRelativeTime(video.publishedAt)}</span>
                  </div>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  className="w-full gap-2"
                  onClick={() => window.open(video.url, '_blank')}
                >
                  <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
                  View on YouTube
                </Button>
              </div>
            </Card>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button 
            onClick={handleAdd} 
            disabled={!video}
            className="gap-2"
          >
            <Check className="w-4 h-4" strokeWidth={1.5} />
            Add to Selection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
