'use client';

import { useState, useEffect, useRef } from 'react';
import { Search, TrendingUp } from 'lucide-react';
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
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  // Fetch suggestions when query changes
  useEffect(() => {
    const fetchSuggestions = async () => {
      if (!query || query.trim().length < 2) {
        setSuggestions([]);
        onVisibilityChange(false);
        return;
      }

      setIsLoading(true);
      try {
        const response = await fetch(`/api/suggestions?q=${encodeURIComponent(query)}`);
        const data = await response.json();

        if (data.success && data.data.suggestions.length > 0) {
          setSuggestions(data.data.suggestions);
          onVisibilityChange(true);
          setSelectedIndex(-1);
        } else {
          setSuggestions([]);
          onVisibilityChange(false);
        }
      } catch (error) {
        console.error('Error fetching suggestions:', error);
        setSuggestions([]);
        onVisibilityChange(false);
      } finally {
        setIsLoading(false);
      }
    };

    // Debounce: wait 300ms after user stops typing
    const timeoutId = setTimeout(fetchSuggestions, 300);
    return () => clearTimeout(timeoutId);
  }, [query, onVisibilityChange]);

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

  const handleSelect = (suggestion: string) => {
    onSelect(suggestion);
    onVisibilityChange(false);
    setSelectedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isVisible || suggestions.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => 
          prev < suggestions.length - 1 ? prev + 1 : prev
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => (prev > 0 ? prev - 1 : -1));
        break;
      case 'Enter':
        if (selectedIndex >= 0) {
          e.preventDefault();
          handleSelect(suggestions[selectedIndex]);
        }
        break;
      case 'Escape':
        e.preventDefault();
        onVisibilityChange(false);
        setSelectedIndex(-1);
        break;
    }
  };

  // Expose keyboard handler for parent component
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (isVisible && ['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) {
        handleKeyDown(e as unknown as React.KeyboardEvent);
      }
    };

    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isVisible, selectedIndex, suggestions, handleKeyDown]);

  if (!isVisible || suggestions.length === 0) {
    return null;
  }

  return (
    <Card 
      ref={suggestionsRef}
      className="absolute top-full left-0 right-0 mt-2 z-50 shadow-lg max-h-96 overflow-y-auto"
    >
      <div className="py-2">
        {isLoading && (
          <div className="px-4 py-2 text-sm text-muted-foreground">
            Loading suggestions...
          </div>
        )}
        {suggestions.map((suggestion, index) => (
          <button
            key={index}
            onClick={() => handleSelect(suggestion)}
            className={`w-full px-4 py-2.5 text-left hover:bg-accent transition-colors flex items-center gap-3 ${
              index === selectedIndex ? 'bg-accent' : ''
            }`}
          >
            <TrendingUp className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <span className="text-sm flex-1">{suggestion}</span>
            {index === selectedIndex && (
              <Search className="w-3 h-3 text-muted-foreground" />
            )}
          </button>
        ))}
      </div>
    </Card>
  );
}
