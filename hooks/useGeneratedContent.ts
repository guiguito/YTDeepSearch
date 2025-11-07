'use client';

import { useState, useEffect, useCallback } from 'react';
import { generatedContentDb } from '@/lib/firebase/firestore-extended';
import { 
  GeneratedContent, 
  CreateGeneratedContentData,
  UpdateGeneratedContentData 
} from '@/types';
import { useAuth } from '@/lib/context/AuthContext';

export function useGeneratedContent() {
  const { user } = useAuth();
  const [contents, setContents] = useState<GeneratedContent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load all content
  const loadContent = useCallback(async () => {
    if (!user?.uid) {
      setContents([]);
      return;
    }

    try {
      setLoading(true);
      const all = await generatedContentDb.getAll(user.uid);
      setContents(all);
    } catch (err) {
      console.error('Error loading content:', err);
      setError('Failed to load content');
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Get content by type
  const loadContentByType = useCallback(async (
    type: 'blog' | 'twitter' | 'linkedin' | 'report' | 'outline' | 'custom'
  ) => {
    if (!user?.uid) return [];

    try {
      setLoading(true);
      const filtered = await generatedContentDb.getByType(user.uid, type);
      return filtered;
    } catch (err) {
      console.error('Error loading content by type:', err);
      return [];
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Save new content
  const saveContent = useCallback(async (
    data: CreateGeneratedContentData
  ): Promise<string | null> => {
    if (!user?.uid) {
      setError('You must be logged in to save content');
      return null;
    }

    try {
      setError(null);
      const id = await generatedContentDb.create(user.uid, data);
      await loadContent();
      return id;
    } catch (err) {
      console.error('Error saving content:', err);
      setError('Failed to save content');
      return null;
    }
  }, [user?.uid, loadContent]);

  // Update content
  const updateContent = useCallback(async (
    contentId: string,
    data: UpdateGeneratedContentData
  ): Promise<boolean> => {
    if (!user?.uid) return false;

    try {
      setError(null);
      const success = await generatedContentDb.update(user.uid, contentId, data);
      
      if (success) {
        await loadContent();
      }
      
      return success;
    } catch (err) {
      console.error('Error updating content:', err);
      setError('Failed to update content');
      return false;
    }
  }, [user?.uid, loadContent]);

  // Delete content
  const deleteContent = useCallback(async (
    contentId: string
  ): Promise<boolean> => {
    if (!user?.uid) return false;

    try {
      setError(null);
      await generatedContentDb.delete(user.uid, contentId);
      await loadContent();
      return true;
    } catch (err) {
      console.error('Error deleting content:', err);
      setError('Failed to delete content');
      return false;
    }
  }, [user?.uid, loadContent]);

  // Get single content item
  const getContent = useCallback(async (
    contentId: string
  ): Promise<GeneratedContent | null> => {
    if (!user?.uid) return null;

    try {
      const content = await generatedContentDb.get(user.uid, contentId);
      return content || null;
    } catch (err) {
      console.error('Error getting content:', err);
      return null;
    }
  }, [user?.uid]);

  // Load content on mount
  useEffect(() => {
    loadContent();
  }, [loadContent]);

  return {
    contents,
    loading,
    error,
    saveContent,
    updateContent,
    deleteContent,
    getContent,
    loadContentByType,
    refresh: loadContent,
  };
}
