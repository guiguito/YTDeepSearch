'use client';

import { useState, useEffect, useCallback } from 'react';
import { searchHistoryDb } from '@/lib/firebase/firestore-extended';
import { SearchHistory, CreateSearchHistoryData } from '@/types';
import { useAuth } from '@/lib/context/AuthContext';

export function useSearchHistory() {
  const { user } = useAuth();
  const [history, setHistory] = useState<SearchHistory[]>([]);
  const [uniqueQueries, setUniqueQueries] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load recent searches
  const loadHistory = useCallback(async (count: number = 10) => {
    if (!user?.uid) {
      setHistory([]);
      setUniqueQueries([]);
      return;
    }

    try {
      setLoading(true);
      const searches = await searchHistoryDb.getRecent(user.uid, count);
      setHistory(searches);
      
      // Extract unique queries
      const queries = await searchHistoryDb.getUniqueQueries(user.uid, 10);
      setUniqueQueries(queries);
    } catch (err) {
      console.error('Error loading search history:', err);
      setError('Failed to load search history');
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Add search to history
  const addSearch = useCallback(async (
    query: string,
    resultCount?: number,
    videoIdsFound?: string[]
  ): Promise<boolean> => {
    if (!user?.uid || !query.trim()) return false;

    try {
      setError(null);
      await searchHistoryDb.create(user.uid, {
        query: query.trim(),
        resultCount,
        videoIdsFound,
      });
      
      // Reload history
      await loadHistory();
      return true;
    } catch (err) {
      console.error('Error adding search:', err);
      setError('Failed to save search');
      return false;
    }
  }, [user?.uid, loadHistory]);

  // Clear all search history
  const clearHistory = useCallback(async (): Promise<boolean> => {
    if (!user?.uid) return false;

    try {
      setError(null);
      await searchHistoryDb.clearAll(user.uid);
      setHistory([]);
      setUniqueQueries([]);
      return true;
    } catch (err) {
      console.error('Error clearing history:', err);
      setError('Failed to clear history');
      return false;
    }
  }, [user?.uid]);

  // Load history on mount
  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return {
    history,
    uniqueQueries,
    loading,
    error,
    addSearch,
    clearHistory,
    refresh: loadHistory,
  };
}
