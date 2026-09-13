'use client';
// Mouse/touch-only suggestions - NO keyboard handling v2.0

import { useState, useEffect, useRef, useCallback } from 'react';
import { TrendingUp, Clock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useSearchHistory } from '@/hooks/useSearchHistory';
import { apiFetch } from '@/lib/api/client';

interface SearchSuggestionsProps {
  query: string;
  onSelect: (suggestion: string) => void;
  isVisible: boolean;
  onVisibilityChange: (visible: boolean) => void;
}

export function SearchSuggestions({ 
  query, 
  onSelect, 
  isVisible,
  onVisibilityChange 
}: SearchSuggestionsProps) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const suggestionsRef = useRef<HTMLDivElement>(null);
  const { uniqueQueries } = useSearchHistory();

  // Fetch suggestions when query changes
  useEffect(() => {
    const fetchSuggestions = async () => {
      if (!query || query.trim().length < 2) {
        setSuggestions([]);
        onVisibilityChange(false);
        return;
      }
      
      // Don't fetch if parent says we shouldn't be visible
      if (!isVisible) {
        return;
      }

      try {
        const response = await apiFetch(`/api/suggestions?q=${encodeURIComponent(query)}`);
        const data = await response.json();

        if (data.success && data.data.suggestions.length > 0) {
          setSuggestions(data.data.suggestions);
          onVisibilityChange(true);
        } else {
          setSuggestions([]);
          onVisibilityChange(false);
        }
      } catch (error) {
        console.error('Error fetching suggestions:', error);
        setSuggestions([]);
        onVisibilityChange(false);
      }
    };

    // Debounce: wait 300ms after user stops typing
    const timeoutId = setTimeout(fetchSuggestions, 300);
    return () => clearTimeout(timeoutId);
  }, [query, isVisible, onVisibilityChange]);

  // Handle click outside to close suggestions
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (suggestionsRef.current && !suggestionsRef.current.contains(event.target as Node)) {
        onVisibilityChange(false);
      }
    };

    if (isVisible) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isVisible, onVisibilityChange]);

  const handleSelect = useCallback((suggestion: string) => {
    onSelect(suggestion);
    onVisibilityChange(false);
  }, [onSelect, onVisibilityChange]);


  // Show recent searches when query is empty or very short
  const showRecentSearches = query.trim().length < 2 && uniqueQueries.length > 0;
  
  // Don't show if not visible or no suggestions/recent searches
  if (!isVisible || (suggestions.length === 0 && !showRecentSearches)) {
    return null;
  }

  return (
    <Card 
      ref={suggestionsRef}
      className="absolute top-full left-0 right-0 mt-2 z-50 shadow-lg max-h-96 overflow-y-auto py-0"
    >
      <div>
        {/* Recent Searches Section */}
        {showRecentSearches && (
          <>
            <div className="px-4 py-2 text-xs font-medium text-muted-foreground border-b">
              Recent Searches
            </div>
            {uniqueQueries.slice(0, 5).map((recentQuery, index) => (
              <button
                key={`recent-${index}`}
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(recentQuery);
                }}
                className="w-full px-4 py-2.5 text-left transition-colors flex items-center gap-3 hover:bg-accent cursor-pointer"
              >
                <Clock className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.5} />
                <span className="text-sm flex-1">{recentQuery}</span>
              </button>
            ))}
          </>
        )}
        
        {/* API Suggestions Section */}
        {suggestions.length > 0 && (
          <>
            {showRecentSearches && (
              <div className="px-4 py-2 text-xs font-medium text-muted-foreground border-b border-t mt-1">
                Trending
              </div>
            )}
            {suggestions.map((suggestion, index) => (
              <button
                key={`suggestion-${index}`}
                type="button"
                tabIndex={-1}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(suggestion);
                }}
                className="w-full px-4 py-2.5 text-left transition-colors flex items-center gap-3 hover:bg-accent cursor-pointer"
              >
                <TrendingUp className="w-4 h-4 text-muted-foreground flex-shrink-0" strokeWidth={1.5} />
                <span className="text-sm flex-1">{suggestion}</span>
              </button>
            ))}
          </>
        )}
      </div>
    </Card>
  );
}
