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
    loadMessages,
    addMessage,
    deleteConversation,
    updateConversationTitle,
    refreshConversations: loadConversations,
  };
}
