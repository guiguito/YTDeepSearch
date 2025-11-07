import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
  DocumentData,
} from 'firebase/firestore';
import { getFirebaseFirestore } from './config';
import { 
  DbTranscript, 
  Project, 
  CreateProjectData, 
  UpdateProjectData, 
  UserPreferences, 
  UpdateUserPreferencesData,
  SearchHistory,
  GeneratedContent,
  ChatConversation,
  ChatMessageRecord,
} from '@/types';

// Lazy initialization to avoid issues with SSR
const getDb = () => getFirebaseFirestore();

// Collection references
const TRANSCRIPTS_COLLECTION = 'transcripts';
const USERS_COLLECTION = 'users';

// Convert Firestore timestamp to Unix timestamp (milliseconds)
const timestampToMs = (timestamp: Timestamp): number => {
  return timestamp.toMillis();
};

// Convert Unix timestamp to Firestore timestamp
const msToTimestamp = (ms: number): Timestamp => {
  return Timestamp.fromMillis(ms);
};

// Transcript operations (mirrors SQLite API)
export const transcriptDb = {
  // Get transcript by video ID
  get: async (videoId: string): Promise<DbTranscript | undefined> => {
    try {
      const db = getDb();
      const docRef = doc(db, TRANSCRIPTS_COLLECTION, videoId);
      const docSnap = await getDoc(docRef);
      
      if (!docSnap.exists()) {
        return undefined;
      }
      
      const data = docSnap.data();
      return {
        video_id: docSnap.id,
        transcript: data.transcript,
        title: data.title,
        description: data.description || '',
        channel_name: data.channelName,
        duration: data.duration,
        fetched_at: timestampToMs(data.fetchedAt),
        language: data.language,
      } as DbTranscript;
    } catch (error) {
      console.error('Error getting transcript:', error);
      return undefined;
    }
  },

  // Insert or update transcript
  upsert: async (transcript: DbTranscript): Promise<void> => {
    try {
      const db = getDb();
      const docRef = doc(db, TRANSCRIPTS_COLLECTION, transcript.video_id);
      await setDoc(docRef, {
        transcript: transcript.transcript,
        title: transcript.title,
        description: transcript.description || '',
        channelName: transcript.channel_name,
        duration: transcript.duration,
        fetchedAt: msToTimestamp(transcript.fetched_at),
        language: transcript.language,
      }, { merge: true });
    } catch (error) {
      console.error('Error upserting transcript:', error);
      throw error;
    }
  },

  // Get multiple transcripts
  getMany: async (videoIds: string[]): Promise<DbTranscript[]> => {
    if (videoIds.length === 0) return [];
    
    try {
      const db = getDb();
      const transcripts: DbTranscript[] = [];
      
      // Firestore 'in' queries are limited to 30 items, so batch if needed
      const batchSize = 30;
      for (let i = 0; i < videoIds.length; i += batchSize) {
        const batch = videoIds.slice(i, i + batchSize);
        const q = query(
          collection(db, TRANSCRIPTS_COLLECTION),
          where('__name__', 'in', batch)
        );
        
        const querySnapshot = await getDocs(q);
        querySnapshot.forEach((doc) => {
          const data = doc.data();
          transcripts.push({
            video_id: doc.id,
            transcript: data.transcript,
            title: data.title,
            description: data.description || '',
            channel_name: data.channelName,
            duration: data.duration,
            fetched_at: timestampToMs(data.fetchedAt),
            language: data.language,
          });
        });
      }
      
      return transcripts;
    } catch (error) {
      console.error('Error getting multiple transcripts:', error);
      return [];
    }
  },

  // Delete transcript
  delete: async (videoId: string): Promise<void> => {
    try {
      const db = getDb();
      const docRef = doc(db, TRANSCRIPTS_COLLECTION, videoId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error('Error deleting transcript:', error);
      throw error;
    }
  },

  // Clear old cache entries (older than specified days)
  clearOldCache: async (daysOld: number): Promise<number> => {
    try {
      const db = getDb();
      const cutoffTime = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
      const cutoffTimestamp = msToTimestamp(cutoffTime);
      
      const q = query(
        collection(db, TRANSCRIPTS_COLLECTION),
        where('fetchedAt', '<', cutoffTimestamp)
      );
      
      const querySnapshot = await getDocs(q);
      let deletedCount = 0;
      
      // Delete in batches
      const deletePromises: Promise<void>[] = [];
      querySnapshot.forEach((document) => {
        deletePromises.push(deleteDoc(document.ref));
        deletedCount++;
      });
      
      await Promise.all(deletePromises);
      return deletedCount;
    } catch (error) {
      console.error('Error clearing old cache:', error);
      return 0;
    }
  },

  // Get cache statistics
  getStats: async (): Promise<{ count: number; oldestEntry: number; newestEntry: number }> => {
    try {
      const db = getDb();
      // Get all transcripts ordered by fetchedAt
      const q = query(
        collection(db, TRANSCRIPTS_COLLECTION),
        orderBy('fetchedAt', 'asc')
      );
      
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) {
        return {
          count: 0,
          oldestEntry: 0,
          newestEntry: 0,
        };
      }
      
      const docs = querySnapshot.docs;
      const oldest = timestampToMs(docs[0].data().fetchedAt);
      const newest = timestampToMs(docs[docs.length - 1].data().fetchedAt);
      
      return {
        count: querySnapshot.size,
        oldestEntry: oldest,
        newestEntry: newest,
      };
    } catch (error) {
      console.error('Error getting cache stats:', error);
      return {
        count: 0,
        oldestEntry: 0,
        newestEntry: 0,
      };
    }
  },
};

// User data operations (for future use)
export const userDb = {
  // Create or update user profile
  setUserProfile: async (userId: string, data: Record<string, unknown>): Promise<void> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId);
      await setDoc(docRef, {
        ...data,
        updatedAt: Timestamp.now(),
      }, { merge: true });
    } catch (error) {
      console.error('Error setting user profile:', error);
      throw error;
    }
  },

  // Get user profile
  getUserProfile: async (userId: string): Promise<DocumentData | undefined> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId);
      const docSnap = await getDoc(docRef);
      return docSnap.exists() ? docSnap.data() : undefined;
    } catch (error) {
      console.error('Error getting user profile:', error);
      return undefined;
    }
  },
};

// Project operations
export const projectDb = {
  // Create a new project
  create: async (userId: string, data: CreateProjectData): Promise<string> => {
    try {
      const db = getDb();
      const projectsCollection = collection(db, USERS_COLLECTION, userId, 'projects');
      const newDocRef = doc(projectsCollection);
      
      const now = Date.now();
      const projectData = {
        ...data,
        createdAt: now,
        updatedAt: now,
        lastAccessedAt: now,
        userId,
      };
      
      await setDoc(newDocRef, projectData);
      return newDocRef.id;
    } catch (error) {
      console.error('Error creating project:', error);
      throw error;
    }
  },

  // Get a single project
  get: async (userId: string, projectId: string): Promise<Project | undefined> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'projects', projectId);
      const docSnap = await getDoc(docRef);
      
      if (!docSnap.exists()) {
        return undefined;
      }
      
      return {
        id: docSnap.id,
        ...docSnap.data(),
      } as Project;
    } catch (error) {
      console.error('Error getting project:', error);
      return undefined;
    }
  },

  // Get all projects for a user
  getAll: async (userId: string): Promise<Project[]> => {
    try {
      const db = getDb();
      const projectsCollection = collection(db, USERS_COLLECTION, userId, 'projects');
      const q = query(projectsCollection, orderBy('updatedAt', 'desc'));
      
      const querySnapshot = await getDocs(q);
      const projects: Project[] = [];
      
      querySnapshot.forEach((doc) => {
        projects.push({
          id: doc.id,
          ...doc.data(),
        } as Project);
      });
      
      return projects;
    } catch (error) {
      console.error('Error getting all projects:', error);
      return [];
    }
  },

  // Get recent projects
  getRecent: async (userId: string, count: number = 5): Promise<Project[]> => {
    try {
      const db = getDb();
      const projectsCollection = collection(db, USERS_COLLECTION, userId, 'projects');
      const q = query(
        projectsCollection,
        orderBy('lastAccessedAt', 'desc'),
        limit(count)
      );
      
      const querySnapshot = await getDocs(q);
      const projects: Project[] = [];
      
      querySnapshot.forEach((doc) => {
        projects.push({
          id: doc.id,
          ...doc.data(),
        } as Project);
      });
      
      return projects;
    } catch (error) {
      console.error('Error getting recent projects:', error);
      return [];
    }
  },

  // Update a project
  update: async (userId: string, projectId: string, data: UpdateProjectData): Promise<void> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'projects', projectId);
      
      await setDoc(docRef, {
        ...data,
        updatedAt: Date.now(),
      }, { merge: true });
    } catch (error) {
      console.error('Error updating project:', error);
      throw error;
    }
  },

  // Update last accessed time
  updateLastAccessed: async (userId: string, projectId: string): Promise<void> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'projects', projectId);
      
      await setDoc(docRef, {
        lastAccessedAt: Date.now(),
      }, { merge: true });
    } catch (error) {
      console.error('Error updating last accessed:', error);
      // Don't throw - this is not critical
    }
  },

  // Delete a project
  delete: async (userId: string, projectId: string): Promise<void> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'projects', projectId);
      await deleteDoc(docRef);
    } catch (error) {
      console.error('Error deleting project:', error);
      throw error;
    }
  },

  // Search projects by name or topic
  search: async (userId: string, searchQuery: string): Promise<Project[]> => {
    try {
      const db = getDb();
      const projectsCollection = collection(db, USERS_COLLECTION, userId, 'projects');
      const querySnapshot = await getDocs(projectsCollection);
      
      const projects: Project[] = [];
      const lowerQuery = searchQuery.toLowerCase();
      
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        const matchesName = data.name?.toLowerCase().includes(lowerQuery);
        const matchesTopic = data.topic?.toLowerCase().includes(lowerQuery);
        const matchesTags = data.tags?.some((tag: string) => 
          tag.toLowerCase().includes(lowerQuery)
        );
        
        if (matchesName || matchesTopic || matchesTags) {
          projects.push({
            id: doc.id,
            ...data,
          } as Project);
        }
      });
      
      return projects.sort((a, b) => b.updatedAt - a.updatedAt);
    } catch (error) {
      console.error('Error searching projects:', error);
      return [];
    }
  },
};

// User preferences operations
export const preferencesDb = {
  // Get user preferences
  get: async (userId: string): Promise<UserPreferences | undefined> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'preferences', 'settings');
      const docSnap = await getDoc(docRef);
      
      if (!docSnap.exists()) {
        return undefined;
      }
      
      return {
        userId,
        ...docSnap.data(),
      } as UserPreferences;
    } catch (error) {
      console.error('Error getting preferences:', error);
      return undefined;
    }
  },

  // Set or update user preferences
  set: async (userId: string, data: UpdateUserPreferencesData): Promise<void> => {
    try {
      const db = getDb();
      const docRef = doc(db, USERS_COLLECTION, userId, 'preferences', 'settings');
      
      await setDoc(docRef, {
        ...data,
        updatedAt: Date.now(),
      }, { merge: true });
    } catch (error) {
      console.error('Error setting preferences:', error);
      throw error;
    }
  },

  // Get or create preferences with defaults
  getOrCreate: async (userId: string): Promise<UserPreferences> => {
    try {
      const existing = await preferencesDb.get(userId);
      if (existing) {
        return existing;
      }
      
      // Create default preferences
      const defaults: UserPreferences = {
        userId,
        theme: 'system',
        defaultContentType: 'blog',
        maxVideos: 10,
        keyboardShortcutsEnabled: true,
        autoSaveEnabled: true,
        recentProjectIds: [],
        favoriteTopics: [],
        updatedAt: Date.now(),
      };
      
      await preferencesDb.set(userId, defaults);
      return defaults;
    } catch (error) {
      console.error('Error getting or creating preferences:', error);
      // Return defaults even if save fails
      return {
        userId,
        theme: 'system',
        defaultContentType: 'blog',
        maxVideos: 10,
        keyboardShortcutsEnabled: true,
        autoSaveEnabled: true,
        recentProjectIds: [],
        favoriteTopics: [],
        updatedAt: Date.now(),
      };
    }
  },
};
