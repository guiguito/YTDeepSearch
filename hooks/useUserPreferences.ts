'use client';

import { useState, useEffect, useCallback } from 'react';
import { preferencesDb } from '@/lib/firebase/firestore';
import { UserPreferences, UpdateUserPreferencesData } from '@/types';
import { useAuth } from '@/lib/context/AuthContext';

export function useUserPreferences() {
  const { user } = useAuth();
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load preferences
  const loadPreferences = useCallback(async () => {
    if (!user?.uid) {
      setPreferences(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const prefs = await preferencesDb.getOrCreate(user.uid);
      setPreferences(prefs);
    } catch (err) {
      console.error('Error loading preferences:', err);
      setError('Failed to load preferences');
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Update preferences
  const updatePreferences = useCallback(async (
    data: UpdateUserPreferencesData
  ): Promise<boolean> => {
    if (!user?.uid) {
      setError('You must be logged in to update preferences');
      return false;
    }

    try {
      setError(null);
      await preferencesDb.set(user.uid, data);
      
      // Update local state optimistically
      if (preferences) {
        setPreferences({
          ...preferences,
          ...data,
          updatedAt: Date.now(),
        });
      }
      
      return true;
    } catch (err) {
      console.error('Error updating preferences:', err);
      setError('Failed to update preferences');
      // Reload to get correct state
      await loadPreferences();
      return false;
    }
  }, [user?.uid, preferences, loadPreferences]);

  // Helper functions for common updates
  const setTheme = useCallback(async (theme: 'light' | 'dark' | 'system') => {
    return updatePreferences({ theme });
  }, [updatePreferences]);

  const setDefaultContentType = useCallback(async (
    contentType: 'blog' | 'twitter' | 'linkedin' | 'report' | 'outline'
  ) => {
    return updatePreferences({ defaultContentType: contentType });
  }, [updatePreferences]);

  const setMaxVideos = useCallback(async (max: number) => {
    return updatePreferences({ maxVideos: max });
  }, [updatePreferences]);

  const toggleKeyboardShortcuts = useCallback(async () => {
    if (!preferences) return false;
    return updatePreferences({ 
      keyboardShortcutsEnabled: !preferences.keyboardShortcutsEnabled 
    });
  }, [preferences, updatePreferences]);

  const toggleAutoSave = useCallback(async () => {
    if (!preferences) return false;
    return updatePreferences({ 
      autoSaveEnabled: !preferences.autoSaveEnabled 
    });
  }, [preferences, updatePreferences]);

  const addRecentProject = useCallback(async (projectId: string) => {
    if (!preferences) return false;
    
    // Add to front, remove duplicates, keep only 5
    const updated = [
      projectId,
      ...preferences.recentProjectIds.filter(id => id !== projectId)
    ].slice(0, 5);
    
    return updatePreferences({ recentProjectIds: updated });
  }, [preferences, updatePreferences]);

  const addFavoriteTopic = useCallback(async (topic: string) => {
    if (!preferences) return false;
    
    // Add if not already in favorites
    if (preferences.favoriteTopics.includes(topic)) {
      return true;
    }
    
    return updatePreferences({ 
      favoriteTopics: [...preferences.favoriteTopics, topic] 
    });
  }, [preferences, updatePreferences]);

  const removeFavoriteTopic = useCallback(async (topic: string) => {
    if (!preferences) return false;
    
    return updatePreferences({ 
      favoriteTopics: preferences.favoriteTopics.filter(t => t !== topic) 
    });
  }, [preferences, updatePreferences]);

  // Load preferences on mount or when user changes
  useEffect(() => {
    loadPreferences();
  }, [loadPreferences]);

  return {
    preferences,
    loading,
    error,
    updatePreferences,
    setTheme,
    setDefaultContentType,
    setMaxVideos,
    toggleKeyboardShortcuts,
    toggleAutoSave,
    addRecentProject,
    addFavoriteTopic,
    removeFavoriteTopic,
    refresh: loadPreferences,
  };
}
