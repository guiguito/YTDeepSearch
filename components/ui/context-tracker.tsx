'use client';

import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AlertTriangle, Zap, CheckCircle } from 'lucide-react';
import { formatTokenCount, calculateContextUsage, getContextWarningLevel } from '@/lib/utils/tokenUtils';

interface ContextTrackerProps {
  tokenCount: number;
  maxTokens?: number;
  isLoading?: boolean;
}

export function ContextTracker({ 
  tokenCount, 
  maxTokens = 1000000, 
  isLoading = false 
}: ContextTrackerProps) {
  const usage = calculateContextUsage(tokenCount, maxTokens);
  const warningLevel = getContextWarningLevel(tokenCount, maxTokens);
  const remaining = maxTokens - tokenCount;

  const getProgressColor = () => {
    switch (warningLevel) {
      case 'danger': return 'bg-red-500';
      case 'warning': return 'bg-yellow-500';
      default: return 'bg-green-500';
    }
  };

  const getIcon = () => {
    switch (warningLevel) {
      case 'danger': return <AlertTriangle className="w-4 h-4 text-red-500" strokeWidth={1.5} />;
      case 'warning': return <Zap className="w-4 h-4 text-yellow-500" strokeWidth={1.5} />;
      default: return <CheckCircle className="w-4 h-4 text-green-500" strokeWidth={1.5} />;
    }
  };

  const getStatusText = () => {
    switch (warningLevel) {
      case 'danger': return 'Context window nearly full';
      case 'warning': return 'High context usage';
      default: return 'Context usage healthy';
    }
  };

  const getBadgeVariant = () => {
    switch (warningLevel) {
      case 'danger': return 'destructive' as const;
      case 'warning': return 'secondary' as const;
      default: return 'default' as const;
    }
  };

  return (
    <Card className="p-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {getIcon()}
            <span className="text-sm font-medium">Context Window</span>
            <Badge variant={getBadgeVariant()}>
              {usage.toFixed(1)}%
            </Badge>
          </div>
          <div className="text-sm text-muted-foreground">
            {formatTokenCount(tokenCount)} / {formatTokenCount(maxTokens)}
          </div>
        </div>

        <div className="space-y-2">
          {/* Custom Progress Bar */}
          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
            <div 
              className={`h-2 rounded-full transition-all duration-300 ${getProgressColor()}`}
              style={{ width: `${Math.min(usage, 100)}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{getStatusText()}</span>
            <span>{formatTokenCount(remaining)} remaining</span>
          </div>
        </div>

        {warningLevel === 'danger' && (
          <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 dark:bg-red-950/20 p-2 rounded">
            <AlertTriangle className="w-3 h-3" strokeWidth={1.5} />
            <span>Warning: Context window is above 80% capacity. Consider removing some videos.</span>
          </div>
        )}

        {isLoading && (
          <div className="text-xs text-muted-foreground animate-pulse">
            Calculating transcript tokens...
          </div>
        )}
      </div>
    </Card>
  );
}