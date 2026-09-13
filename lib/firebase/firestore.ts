import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  limit,
  Timestamp,
  DocumentData,
} from 'firebase/firestore';
import { getFirebaseFirestore } from './config';
import { 
  Project, 
  ProjectVideo,
  CreateProjectData, 
  UpdateProjectData, 
  UserPreferences, 
  UpdateUserPreferencesData,
  SelectedVideo,
  YouTubeVideo,
} from '@/types';

// Lazy initialization to avoid issues with SSR
const getDb = () => getFirebaseFirestore();

// Collection references
const USERS_COLLECTION = 'users';

/**
 * Selection -> storage. Keeps the AI's verdict (isAiSelected, reasoning, scores)
 * so reopening a project restores the selection as the user left it rather than
 * as a list of anonymous ids. Drops `description` on purpose (see ProjectVideo).
 */
export const toProjectVideos = (videos: SelectedVideo[]): ProjectVideo[] =>
  videos.map((v) => ({
    id: v.id,
    title: v.title,
    thumbnail: v.thumbnail,
    channelName: v.channelName,
    channelId: v.channelId,
    duration: v.duration,
    viewCount: v.viewCount,
    publishedAt: v.publishedAt,
    url: v.url,
    isAiSelected: v.isAiSelected,
    selectionReason: v.selectionReason,
    relevanceScore: v.relevanceScore,
    qualityScore: v.qualityScore,
    addedAt: v.addedAt instanceof Date ? v.addedAt.getTime() : Date.now(),
  }));

/** Storage -> the YouTubeVideo shape addVideo() expects. */
export const fromProjectVideo = (v: ProjectVideo): YouTubeVideo => ({
  id: v.id,
  title: v.title,
  description: '',
  thumbnail: v.thumbnail,
  channelName: v.channelName,
  channelId: v.channelId,
  duration: v.duration,
  viewCount: v.viewCount,
  publishedAt: v.publishedAt,
  url: v.url,
});

// User data operations (for future use)
export const userDb = {
  // Create or update user profile
  setUserProfile: async (userId: string, data: Record<string, unknown>): Promise<void> => {
    const db = getDb();
    const docRef = doc(db, USERS_COLLECTION, userId);
    await setDoc(docRef, {
      ...data,
      updatedAt: Timestamp.now(),
    }, { merge: true });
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
    const db = getDb();
    const docRef = doc(db, USERS_COLLECTION, userId, 'projects', projectId);
    
    await setDoc(docRef, {
      ...data,
      updatedAt: Date.now(),
    }, { merge: true });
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
    const db = getDb();
    const docRef = doc(db, USERS_COLLECTION, userId, 'projects', projectId);
    await deleteDoc(docRef);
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
    const db = getDb();
    const docRef = doc(db, USERS_COLLECTION, userId, 'preferences', 'settings');
    
    await setDoc(docRef, {
      ...data,
      updatedAt: Date.now(),
    }, { merge: true });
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
