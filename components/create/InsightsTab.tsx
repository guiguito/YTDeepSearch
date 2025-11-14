'use client';

import { useMemo } from 'react';
import { SelectedVideo } from '@/types';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { BarChart, Calendar, Eye, Clock, Video as VideoIcon, TrendingUp, Users, Globe } from 'lucide-react';

interface InsightsTabProps {
  selectedVideos: SelectedVideo[];
  topic: string;
}

export function InsightsTab({ selectedVideos, topic }: InsightsTabProps) {
  const insights = useMemo(() => {
    if (selectedVideos.length === 0) return null;

    // Total views
    const totalViews = selectedVideos.reduce((sum, v) => sum + (v.viewCount || 0), 0);
    const avgViews = Math.round(totalViews / selectedVideos.length);

    // Duration analysis
    const durations = selectedVideos.map(v => {
      const parts = v.duration.split(':').reverse();
      const seconds = parseInt(parts[0] || '0');
      const minutes = parseInt(parts[1] || '0');
      const hours = parseInt(parts[2] || '0');
      return hours * 3600 + minutes * 60 + seconds;
    });
    const totalSeconds = durations.reduce((sum, d) => sum + d, 0);
    const avgDuration = Math.round(totalSeconds / selectedVideos.length);
    const totalDuration = totalSeconds;

    // Format duration
    const formatDuration = (seconds: number) => {
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      if (h > 0) return `${h}h ${m}m ${s}s`;
      if (m > 0) return `${m}m ${s}s`;
      return `${s}s`;
    };

    // Channel distribution
    const channelCounts = selectedVideos.reduce((acc, v) => {
      acc[v.channelName] = (acc[v.channelName] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    const topChannels = Object.entries(channelCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5);

    // Publication dates
    const publishDates = selectedVideos
      .map(v => new Date(v.publishedAt))
      .sort((a, b) => a.getTime() - b.getTime());
    const oldestVideo = publishDates[0];
    const newestVideo = publishDates[publishDates.length - 1];

    // Most and least viewed
    const sortedByViews = [...selectedVideos].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));
    const mostViewed = sortedByViews[0];
    const leastViewed = sortedByViews[sortedByViews.length - 1];

    // Longest and shortest
    const sortedByDuration = selectedVideos.map((v, idx) => ({ video: v, duration: durations[idx] }))
      .sort((a, b) => b.duration - a.duration);
    const longest = sortedByDuration[0];
    const shortest = sortedByDuration[sortedByDuration.length - 1];

    return {
      totalViews,
      avgViews,
      totalDuration: formatDuration(totalDuration),
      avgDuration: formatDuration(avgDuration),
      topChannels,
      oldestVideo,
      newestVideo,
      mostViewed,
      leastViewed,
      longest,
      shortest,
    };
  }, [selectedVideos]);

  if (selectedVideos.length === 0) {
    return (
      <div className="text-center py-12 space-y-4">
        <BarChart className="w-16 h-16 mx-auto text-muted-foreground" strokeWidth={1.5} />
        <div>
          <h3 className="text-lg font-semibold mb-2">No Videos Selected</h3>
          <p className="text-muted-foreground text-sm">
            Select some videos from the dashboard to see insights and analytics.
          </p>
        </div>
      </div>
    );
  }

  if (!insights) return null;

  return (
    <div className="space-y-6">
      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <VideoIcon className="w-5 h-5 text-blue-500" strokeWidth={1.5} />
            <span className="text-sm text-muted-foreground">Total Videos</span>
          </div>
          <p className="text-3xl font-bold">{selectedVideos.length}</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <Eye className="w-5 h-5 text-green-500" strokeWidth={1.5} />
            <span className="text-sm text-muted-foreground">Total Views</span>
          </div>
          <p className="text-3xl font-bold">{insights.totalViews.toLocaleString()}</p>
          <p className="text-xs text-muted-foreground mt-1">Avg: {insights.avgViews.toLocaleString()}</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <Clock className="w-5 h-5 text-purple-500" strokeWidth={1.5} />
            <span className="text-sm text-muted-foreground">Total Duration</span>
          </div>
          <p className="text-3xl font-bold">{insights.totalDuration}</p>
          <p className="text-xs text-muted-foreground mt-1">Avg: {insights.avgDuration}</p>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-2">
            <Users className="w-5 h-5 text-orange-500" strokeWidth={1.5} />
            <span className="text-sm text-muted-foreground">Unique Channels</span>
          </div>
          <p className="text-3xl font-bold">{insights.topChannels.length}</p>
        </Card>
      </div>

      {/* Top Channels */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-blue-500" strokeWidth={1.5} />
          Top Channels
        </h3>
        <div className="space-y-3">
          {insights.topChannels.map(([channel, count]) => (
            <div key={channel} className="flex items-center justify-between">
              <div className="flex items-center gap-2 flex-1">
                <Globe className="w-4 h-4 text-muted-foreground" strokeWidth={1.5} />
                <span className="text-sm font-medium truncate">{channel}</span>
              </div>
              <Badge variant="secondary">{count} video{count !== 1 ? 's' : ''}</Badge>
            </div>
          ))}
        </div>
      </Card>

      {/* Extremes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Most & Least Viewed */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Eye className="w-5 h-5 text-green-500" strokeWidth={1.5} />
            View Count Range
          </h3>
          <div className="space-y-4">
            <div>
              <p className="text-xs text-muted-foreground mb-2">Most Viewed</p>
              <p className="font-medium text-sm truncate">{insights.mostViewed.title}</p>
              <p className="text-lg font-bold text-green-600">{insights.mostViewed.viewCount?.toLocaleString()} views</p>
            </div>
            <div className="border-t pt-4">
              <p className="text-xs text-muted-foreground mb-2">Least Viewed</p>
              <p className="font-medium text-sm truncate">{insights.leastViewed.title}</p>
              <p className="text-lg font-bold">{insights.leastViewed.viewCount?.toLocaleString()} views</p>
            </div>
          </div>
        </Card>

        {/* Longest & Shortest */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Clock className="w-5 h-5 text-purple-500" strokeWidth={1.5} />
            Duration Range
          </h3>
          <div className="space-y-4">
            <div>
              <p className="text-xs text-muted-foreground mb-2">Longest Video</p>
              <p className="font-medium text-sm truncate">{insights.longest.video.title}</p>
              <p className="text-lg font-bold text-purple-600">{insights.longest.video.duration}</p>
            </div>
            <div className="border-t pt-4">
              <p className="text-xs text-muted-foreground mb-2">Shortest Video</p>
              <p className="font-medium text-sm truncate">{insights.shortest.video.title}</p>
              <p className="text-lg font-bold">{insights.shortest.video.duration}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Publication Timeline */}
      <Card className="p-6">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-orange-500" strokeWidth={1.5} />
          Publication Timeline
        </h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Oldest Video</span>
            <span className="font-medium">{insights.oldestVideo.toLocaleDateString()}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Newest Video</span>
            <span className="font-medium">{insights.newestVideo.toLocaleDateString()}</span>
          </div>
          <div className="flex items-center justify-between pt-3 border-t">
            <span className="text-sm text-muted-foreground">Time Span</span>
            <span className="font-medium">
              {Math.round((insights.newestVideo.getTime() - insights.oldestVideo.getTime()) / (1000 * 60 * 60 * 24))} days
            </span>
          </div>
        </div>
      </Card>

      {/* Topic Summary */}
      <Card className="p-6 bg-gradient-to-br from-blue-50 to-purple-50 dark:from-blue-950/20 dark:to-purple-950/20">
        <h3 className="text-lg font-semibold mb-2">Collection Summary</h3>
        <p className="text-muted-foreground">
          You&apos;ve selected <strong>{selectedVideos.length}</strong> videos about <strong>{topic}</strong>, 
          spanning <strong>{Math.round((insights.newestVideo.getTime() - insights.oldestVideo.getTime()) / (1000 * 60 * 60 * 24))}</strong> days 
          of content with a combined total of <strong>{insights.totalViews.toLocaleString()}</strong> views 
          and <strong>{insights.totalDuration}</strong> of video content.
        </p>
      </Card>
    </div>
  );
}
