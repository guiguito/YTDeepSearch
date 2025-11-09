'use client';

import { useState, useEffect, useCallback } from 'react';
import { chatHistoryDb } from '@/lib/firebase/firestore-extended';
import { 
  ChatConversation, 
  ChatMessageRecord, 
  CreateChatConversationData,
  CreateChatMessageData 
} from '@/types';
import { useAuth } from '@/lib/context/AuthContext';

export function useChatHistory() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [currentConversation, setCurrentConversation] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load all conversations
  const loadConversations = useCallback(async () => {
    if (!user?.uid) {
      setConversations([]);
      return;
    }

    try {
      setLoading(true);
      const convos = await chatHistoryDb.getAllConversations(user.uid);
      setConversations(convos);
    } catch (err) {
      console.error('Error loading conversations:', err);
      setError('Failed to load conversations');
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Create new conversation
  const createConversation = useCallback(async (
    data: CreateChatConversationData
  ): Promise<string | null> => {
    if (!user?.uid) {
      setError('You must be logged in to create a conversation');
      return null;
    }

    try {
      setError(null);
      const id = await chatHistoryDb.createConversation(user.uid, data);
      setCurrentConversation(id);
      await loadConversations();
      return id;
    } catch (err) {
      console.error('Error creating conversation:', err);
      setError('Failed to create conversation');
      return null;
    }
  }, [user?.uid, loadConversations]);

  // Load messages for a conversation
  const loadMessages = useCallback(async (conversationId: string) => {
    if (!user?.uid) return;

    try {
      setLoading(true);
      setError(null);
      const msgs = await chatHistoryDb.getMessages(user.uid, conversationId);
      setMessages(msgs);
      setCurrentConversation(conversationId);
    } catch (err) {
      console.error('Error loading messages:', err);
      setError('Failed to load messages');
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Add message to current conversation
  const addMessage = useCallback(async (
    conversationId: string,
    data: CreateChatMessageData
  ): Promise<boolean> => {
    if (!user?.uid) {
      setError('You must be logged in to add messages');
      return false;
    }

    try {
      setError(null);
      await chatHistoryDb.addMessage(user.uid, conversationId, data);
      
      // Reload messages to include the new one
      await loadMessages(conversationId);
      
      return true;
    } catch (err) {
      console.error('Error adding message:', err);
      setError('Failed to add message');
      return false;
    }
  }, [user?.uid, loadMessages]);

  // Delete conversation
  const deleteConversation = useCallback(async (
    conversationId: string
  ): Promise<boolean> => {
    if (!user?.uid) {
      setError('You must be logged in to delete conversations');
      return false;
    }

    try {
      setError(null);
      await chatHistoryDb.deleteConversation(user.uid, conversationId);
      
      // Clear current conversation if it was deleted
      if (currentConversation === conversationId) {
        setCurrentConversation(null);
        setMessages([]);
      }
      
      await loadConversations();
      return true;
    } catch (err) {
      console.error('Error deleting conversation:', err);
      setError('Failed to delete conversation');
      return false;
    }
  }, [user?.uid, currentConversation, loadConversations]);

  // Update conversation title
  const updateConversationTitle = useCallback(async (
    conversationId: string,
    title: string
  ): Promise<boolean> => {
    if (!user?.uid) return false;

    try {
      const success = await chatHistoryDb.updateConversationTitle(
        user.uid,
        conversationId,
        title
      );
      
      if (success) {
        await loadConversations();
      }
      
      return success;
    } catch (err) {
      console.error('Error updating title:', err);
      return false;
    }
  }, [user?.uid, loadConversations]);

  // Update conversation icebreakers
  const updateConversationIcebreakers = useCallback(async (
    conversationId: string,
    icebreakers: Array<{ question: string; category: string }>
  ): Promise<boolean> => {
    if (!user?.uid) return false;

    try {
      // Update local state immediately for instant UI feedback
      setConversations(prev => 
        prev.map(c => c.id === conversationId ? { ...c, icebreakers } : c)
      );
      
      const success = await chatHistoryDb.updateConversationIcebreakers(
        user.uid,
        conversationId,
        icebreakers
      );
      
      if (success) {
        console.log('Icebreakers saved successfully to Firestore');
        // Refresh in background to ensure sync
        loadConversations();
      } else {
        // Revert on failure
        await loadConversations();
      }
      
      return success;
    } catch (err) {
      console.error('Error updating icebreakers:', err);
      // Revert on error
      await loadConversations();
      return false;
    }
  }, [user?.uid, loadConversations]);

  // Get or create conversation by projectId
  const getOrCreateConversationByProjectId = useCallback(async (
    projectId: string,
    data: CreateChatConversationData
  ): Promise<string | null> => {
    console.log('getOrCreateConversationByProjectId called:', { projectId, userId: user?.uid });
    
    if (!user?.uid) {
      console.log('User not logged in, cannot create conversation');
      setError('You must be logged in');
      return null;
    }

    try {
      setError(null);
      
      // First, try to find existing conversation for this project
      console.log('Looking for existing conversation...');
      const existing = await chatHistoryDb.getConversationByProjectId(user.uid, projectId);
      
      if (existing) {
        console.log('Found existing conversation:', existing.id, 'with icebreakers:', existing.icebreakers);
        // Set current conversation and load its messages
        setCurrentConversation(existing.id);
        // Update conversations array immediately if this conversation isn't already in it
        setConversations(prev => {
          const exists = prev.some(c => c.id === existing.id);
          if (!exists) {
            return [existing, ...prev];
          }
          // Update existing entry with latest data (including icebreakers)
          return prev.map(c => c.id === existing.id ? existing : c);
        });
        await loadMessages(existing.id);
        // Refresh full list in background
        loadConversations();
        return existing.id;
      }
      
      console.log('No existing conversation, creating new one...');
      // If no existing conversation, create a new one with projectId
      const conversationData: CreateChatConversationData = {
        ...data,
        projectId,
      };
      
      const id = await chatHistoryDb.createConversation(user.uid, conversationData);
      console.log('Created new conversation:', id);
      setCurrentConversation(id);
      await loadConversations();
      return id;
    } catch (err) {
      console.error('Error getting or creating conversation:', err);
      setError('Failed to load conversation');
      return null;
    }
  }, [user?.uid, loadConversations, loadMessages]);

  // Load conversations on mount
  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  return {
    conversations,
    currentConversation,
    messages,
    loading,
    error,
    createConversation,
    getOrCreateConversationByProjectId,
    loadMessages,
    addMessage,
    deleteConversation,
    updateConversationTitle,
    updateConversationIcebreakers,
    refreshConversations: loadConversations,
  };
}
