import {
  collection,
  doc,
  getDoc,
  getDocs,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  addDoc,
  updateDoc,
  increment,
  type DocumentData,
} from 'firebase/firestore';
import { getFirebaseFirestore } from './config';
import {
  SearchHistory,
  CreateSearchHistoryData,
  GeneratedContent,
  CreateGeneratedContentData,
  UpdateGeneratedContentData,
  ContentVersion,
  ChatConversation,
  ChatMessageRecord,
  CreateChatConversationData,
  CreateChatMessageData,
} from '@/types';

const getDb = () => getFirebaseFirestore();
const USERS_COLLECTION = 'users';

// Search History Operations
export const searchHistoryDb = {
  // Add search to history
  create: async (userId: string, data: CreateSearchHistoryData): Promise<string> => {
    try {
      const db = getDb();
      const historyCollection = collection(db, USERS_COLLECTION, userId, 'searchHistory');
      
      // Filter out undefined values - Firestore doesn't accept them
      const cleanData: Record<string, string | number | string[]> = {
        query: data.query,
        timestamp: Date.now(),
      };
      
      // Only add optional fields if they have values
      if (data.resultCount !== undefined) {
        cleanData.resultCount = data.resultCount;
      }
      if (data.videoIdsFound !== undefined && data.videoIdsFound.length > 0) {
        cleanData.videoIdsFound = data.videoIdsFound;
      }
      
      const docRef = await addDoc(historyCollection, cleanData);
      
      return docRef.id;
    } catch (error) {
      console.error('Error creating search history:', error);
      throw error;
    }
  },

  // Get recent searches
  getRecent: async (userId: string, count: number = 10): Promise<SearchHistory[]> => {
    try {
      const db = getDb();
      const historyCollection = collection(db, USERS_COLLECTION, userId, 'searchHistory');
      const q = query(historyCollection, orderBy('timestamp', 'desc'), limit(count));
      
      const querySnapshot = await getDocs(q);
      const searches: SearchHistory[] = [];
      
      querySnapshot.forEach((doc) => {
        searches.push({
          id: doc.id,
          userId,
          ...doc.data(),
        } as SearchHistory);
      });
      
      return searches;
    } catch (error) {
      console.error('Error getting recent searches:', error);
      return [];
    }
  },

  // Get unique search queries (for suggestions)
  getUniqueQueries: async (userId: string, count: number = 10): Promise<string[]> => {
    try {
      const searches = await searchHistoryDb.getRecent(userId, 50);
      const uniqueQueries = [...new Set(searches.map(s => s.query))];
      return uniqueQueries.slice(0, count);
    } catch (error) {
      console.error('Error getting unique queries:', error);
      return [];
    }
  },

  // Clear all search history
  clearAll: async (userId: string): Promise<void> => {
    try {
      const db = getDb();
      const historyCollection = collection(db, USERS_COLLECTION, userId, 'searchHistory');
      const querySnapshot = await getDocs(historyCollection);
      
      const deletePromises: Promise<void>[] = [];
      querySnapshot.forEach((document) => {
        deletePromises.push(deleteDoc(document.ref));
      });
      
      await Promise.all(deletePromises);
    } catch (error) {
      console.error('Error clearing search history:', error);
      throw error;
    }
  },
};

// Generated Content Operations
export const generatedContentDb = {
  // Create new generated content
  create: async (userId: string, data: CreateGeneratedContentData): Promise<string> => {
    try {
      const db = getDb();
      const contentCollection = collection(db, USERS_COLLECTION, userId, 'generatedContent');
      
      const now = Date.now();
      // Initialize with first version
      const initialVersion = {
        version: 1,
        content: data.content,
        createdAt: now,
      };
      
      const docRef = await addDoc(contentCollection, {
        ...data,
        createdAt: now,
        updatedAt: now,
        versions: [initialVersion],
        currentVersion: 1,
      });
      
      return docRef.id;
    } catch (error) {
      console.error('Error creating generated content:', error);
      throw error;
    }
  },

  // Get single content item
  get: async (userId: string, contentId: string): Promise<GeneratedContent | undefined> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'generatedContent', contentId);
      const docSnap = await getDoc(docRef);
      
      if (!docSnap.exists()) {
        return undefined;
      }
      
      return {
        id: docSnap.id,
        userId,
        ...docSnap.data(),
      } as GeneratedContent;
    } catch (error) {
      console.error('Error getting generated content:', error);
      return undefined;
    }
  },

  // Get all content for user
  getAll: async (userId: string): Promise<GeneratedContent[]> => {
    try {
      const db = getDb();
      const contentCollection = collection(db, USERS_COLLECTION, userId, 'generatedContent');
      const q = query(contentCollection, orderBy('createdAt', 'desc'));
      
      const querySnapshot = await getDocs(q);
      const contents: GeneratedContent[] = [];
      
      querySnapshot.forEach((doc) => {
        contents.push({
          id: doc.id,
          userId,
          ...doc.data(),
        } as GeneratedContent);
      });
      
      return contents;
    } catch (error) {
      console.error('Error getting all generated content:', error);
      return [];
    }
  },

  // Get content by type
  getByType: async (
    userId: string,
    type: 'blog' | 'twitter' | 'linkedin' | 'report' | 'outline' | 'custom'
  ): Promise<GeneratedContent[]> => {
    try {
      const db = getDb();
      const contentCollection = collection(db, USERS_COLLECTION, userId, 'generatedContent');
      const q = query(
        contentCollection,
        where('type', '==', type),
        orderBy('createdAt', 'desc')
      );
      
      const querySnapshot = await getDocs(q);
      const contents: GeneratedContent[] = [];
      
      querySnapshot.forEach((doc) => {
        contents.push({
          id: doc.id,
          userId,
          ...doc.data(),
        } as GeneratedContent);
      });
      
      return contents;
    } catch (error) {
      console.error('Error getting content by type:', error);
      return [];
    }
  },

  // Update content
  update: async (
    userId: string,
    contentId: string,
    data: UpdateGeneratedContentData
  ): Promise<boolean> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'generatedContent', contentId);
      
      // Get current document to retrieve versions
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        return false;
      }
      
      const currentData = docSnap.data() as GeneratedContent;
      const currentVersions = currentData.versions || [];
      const nextVersion = (currentData.currentVersion || 1) + 1;
      const now = Date.now();

      // If content is being updated, create a new version
      const updateData: Record<string, unknown> = {
        ...data,
        updatedAt: now,
      };

      if (data.content) {
        const newVersion: ContentVersion = {
          version: nextVersion,
          content: data.content,
          createdAt: now,
        };

        updateData.versions = [...currentVersions, newVersion];
        updateData.currentVersion = nextVersion;
      }

      await updateDoc(docRef, updateData as DocumentData);
      
      return true;
    } catch (error) {
      console.error('Error updating generated content:', error);
      return false;
    }
  },

  // Delete content
  delete: async (userId: string, contentId: string): Promise<void> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'generatedContent', contentId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error('Error deleting generated content:', error);
      throw error;
    }
  },
};

// Chat History Operations
export const chatHistoryDb = {
  // Create new conversation
  createConversation: async (
    userId: string,
    data: CreateChatConversationData
  ): Promise<string> => {
    try {
      const db = getDb();
      const conversationsCollection = collection(db, USERS_COLLECTION, userId, 'chatConversations');
      
      const now = Date.now();
      const docRef = await addDoc(conversationsCollection, {
        ...data,
        messageCount: 0,
        createdAt: now,
        updatedAt: now,
        lastMessageAt: now,
      });
      
      return docRef.id;
    } catch (error) {
      console.error('Error creating conversation:', error);
      throw error;
    }
  },

  // Get single conversation
  getConversation: async (
    userId: string,
    conversationId: string
  ): Promise<ChatConversation | undefined> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'chatConversations', conversationId);
      const docSnap = await getDoc(docRef);
      
      if (!docSnap.exists()) {
        return undefined;
      }
      
      return {
        id: docSnap.id,
        userId,
        ...docSnap.data(),
      } as ChatConversation;
    } catch (error) {
      console.error('Error getting conversation:', error);
      return undefined;
    }
  },

  // Get all conversations
  getAllConversations: async (userId: string): Promise<ChatConversation[]> => {
    try {
      const db = getDb();
      const conversationsCollection = collection(db, USERS_COLLECTION, userId, 'chatConversations');
      const q = query(conversationsCollection, orderBy('lastMessageAt', 'desc'));
      
      const querySnapshot = await getDocs(q);
      const conversations: ChatConversation[] = [];
      
      querySnapshot.forEach((doc) => {
        conversations.push({
          id: doc.id,
          userId,
          ...doc.data(),
        } as ChatConversation);
      });
      
      return conversations;
    } catch (error) {
      console.error('Error getting conversations:', error);
      return [];
    }
  },

  // Get conversation by projectId
  getConversationByProjectId: async (
    userId: string,
    projectId: string
  ): Promise<ChatConversation | undefined> => {
    try {
      const db = getDb();
      const conversationsCollection = collection(db, USERS_COLLECTION, userId, 'chatConversations');
      const q = query(
        conversationsCollection,
        where('projectId', '==', projectId),
        limit(1)
      );
      
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) {
        return undefined;
      }
      
      const docSnap = querySnapshot.docs[0];
      return {
        id: docSnap.id,
        userId,
        ...docSnap.data(),
      } as ChatConversation;
    } catch (error) {
      console.error('Error getting conversation by projectId:', error);
      return undefined;
    }
  },

  // Add message to conversation
  addMessage: async (
    userId: string,
    conversationId: string,
    data: CreateChatMessageData
  ): Promise<string> => {
    try {
      const db = getDb();
      const messagesCollection = collection(
        db,
        USERS_COLLECTION,
        userId,
        'chatConversations',
        conversationId,
        'messages'
      );
      
      const messageDoc = await addDoc(messagesCollection, {
        ...data,
        timestamp: Date.now(),
      });
      
      // Update conversation metadata
      const conversationRef = doc(db, USERS_COLLECTION, userId, 'chatConversations', conversationId);
      await updateDoc(conversationRef, {
        messageCount: increment(1),
        lastMessageAt: Date.now(),
        updatedAt: Date.now(),
      });
      
      return messageDoc.id;
    } catch (error) {
      console.error('Error adding message:', error);
      throw error;
    }
  },

  // Get messages for conversation
  getMessages: async (
    userId: string,
    conversationId: string
  ): Promise<ChatMessageRecord[]> => {
    try {
      const db = getDb();
      const messagesCollection = collection(
        db,
        USERS_COLLECTION,
        userId,
        'chatConversations',
        conversationId,
        'messages'
      );
      const q = query(messagesCollection, orderBy('timestamp', 'asc'));
      
      const querySnapshot = await getDocs(q);
      const messages: ChatMessageRecord[] = [];
      
      querySnapshot.forEach((doc) => {
        messages.push({
          id: doc.id,
          conversationId,
          ...doc.data(),
        } as ChatMessageRecord);
      });
      
      return messages;
    } catch (error) {
      console.error('Error getting messages:', error);
      return [];
    }
  },

  // Delete conversation and all its messages
  deleteConversation: async (userId: string, conversationId: string): Promise<void> => {
    try {
      const db = getDb();
      
      // Delete all messages first
      const messagesCollection = collection(
        db,
        USERS_COLLECTION,
        userId,
        'chatConversations',
        conversationId,
        'messages'
      );
      const messagesSnapshot = await getDocs(messagesCollection);
      
      const deletePromises: Promise<void>[] = [];
      messagesSnapshot.forEach((document) => {
        deletePromises.push(deleteDoc(document.ref));
      });
      
      await Promise.all(deletePromises);
      
      // Delete conversation
      const conversationRef = doc(db, USERS_COLLECTION, userId, 'chatConversations', conversationId);
      await deleteDoc(conversationRef);
    } catch (error) {
      console.error('Error deleting conversation:', error);
      throw error;
    }
  },

  // Update conversation title
  updateConversationTitle: async (
    userId: string,
    conversationId: string,
    title: string
  ): Promise<boolean> => {
    try {
      const db = getDb();
      const conversationRef = doc(db, USERS_COLLECTION, userId, 'chatConversations', conversationId);
      
      await updateDoc(conversationRef, {
        title,
        updatedAt: Date.now(),
      });
      
      return true;
    } catch (error) {
      console.error('Error updating conversation title:', error);
      return false;
    }
  },

  // Update conversation icebreakers
  updateConversationIcebreakers: async (
    userId: string,
    conversationId: string,
    icebreakers: Array<{ question: string; category: string }>
  ): Promise<boolean> => {
    try {
      const db = getDb();
      const conversationRef = doc(db, USERS_COLLECTION, userId, 'chatConversations', conversationId);
      
      await updateDoc(conversationRef, {
        icebreakers,
        updatedAt: Date.now(),
      });
      
      return true;
    } catch (error) {
      console.error('Error updating conversation icebreakers:', error);
      return false;
    }
  },
};
