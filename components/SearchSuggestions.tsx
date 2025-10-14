'use client';
// Mouse/touch-only suggestions - NO keyboard handling v2.0

import { useState, useEffect, useRef, useCallback } from 'react';
import { TrendingUp } from 'lucide-react';
import { Card } from '@/components/ui/card';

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
        const response = await fetch(`/api/suggestions?q=${encodeURIComponent(query)}`);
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


  // Don't show if not visible or no suggestions
  if (!isVisible || suggestions.length === 0) {
    return null;
  }

  return (
    <Card 
      ref={suggestionsRef}
      className="absolute top-full left-0 right-0 mt-2 z-50 shadow-lg max-h-96 overflow-y-auto py-0"
    >
      <div>
        {suggestions.map((suggestion, index) => (
          <button
            key={index}
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              // Prevent the button from stealing focus from the input
              e.preventDefault();
              handleSelect(suggestion);
            }}
            className="w-full px-4 py-2.5 text-left transition-colors flex items-center gap-3 hover:bg-accent cursor-pointer"
          >
            <TrendingUp className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <span className="text-sm flex-1">{suggestion}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
