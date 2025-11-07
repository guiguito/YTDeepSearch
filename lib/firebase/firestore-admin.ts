import { getAdminFirestore } from './admin';
import { DbTranscript } from '@/types';
import { FieldValue } from 'firebase-admin/firestore';

const db = getAdminFirestore();

// Collection references
const TRANSCRIPTS_COLLECTION = 'transcripts';
const USERS_COLLECTION = 'users';

// Transcript operations (mirrors client API but uses Admin SDK)
export const transcriptDb = {
  // Get transcript by video ID
  get: async (videoId: string): Promise<DbTranscript | undefined> => {
    try {
      const docRef = db.collection(TRANSCRIPTS_COLLECTION).doc(videoId);
      const docSnap = await docRef.get();
      
      if (!docSnap.exists) {
        return undefined;
      }
      
      const data = docSnap.data();
      if (!data) return undefined;
      
      return {
        video_id: docSnap.id,
        transcript: data.transcript,
        title: data.title,
        description: data.description || '',
        channel_name: data.channelName,
        duration: data.duration,
        fetched_at: data.fetchedAt?.toMillis() || Date.now(),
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
      const docRef = db.collection(TRANSCRIPTS_COLLECTION).doc(transcript.video_id);
      await docRef.set({
        transcript: transcript.transcript,
        title: transcript.title,
        description: transcript.description || '',
        channelName: transcript.channel_name,
        duration: transcript.duration,
        fetchedAt: FieldValue.serverTimestamp(),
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
      const transcripts: DbTranscript[] = [];
      
      // Firestore 'in' queries are limited to 30 items
      const batchSize = 30;
      for (let i = 0; i < videoIds.length; i += batchSize) {
        const batch = videoIds.slice(i, i + batchSize);
        const snapshot = await db.collection(TRANSCRIPTS_COLLECTION)
          .where('__name__', 'in', batch)
          .get();
        
        snapshot.forEach((doc) => {
          const data = doc.data();
          transcripts.push({
            video_id: doc.id,
            transcript: data.transcript,
            title: data.title,
            description: data.description || '',
            channel_name: data.channelName,
            duration: data.duration,
            fetched_at: data.fetchedAt?.toMillis() || Date.now(),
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
      await db.collection(TRANSCRIPTS_COLLECTION).doc(videoId).delete();
    } catch (error) {
      console.error('Error deleting transcript:', error);
      throw error;
    }
  },

  // Clear old cache entries (older than specified days)
  clearOldCache: async (daysOld: number): Promise<number> => {
    try {
      const cutoffTime = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
      const cutoffDate = new Date(cutoffTime);
      
      const snapshot = await db.collection(TRANSCRIPTS_COLLECTION)
        .where('fetchedAt', '<', cutoffDate)
        .get();
      
      const batch = db.batch();
      let deletedCount = 0;
      
      snapshot.forEach((doc) => {
        batch.delete(doc.ref);
        deletedCount++;
      });
      
      if (deletedCount > 0) {
        await batch.commit();
      }
      
      return deletedCount;
    } catch (error) {
      console.error('Error clearing old cache:', error);
      return 0;
    }
  },

  // Get cache statistics
  getStats: async (): Promise<{ count: number; oldestEntry: number; newestEntry: number }> => {
    try {
      const snapshot = await db.collection(TRANSCRIPTS_COLLECTION)
        .orderBy('fetchedAt', 'asc')
        .get();
      
      if (snapshot.empty) {
        return {
          count: 0,
          oldestEntry: 0,
          newestEntry: 0,
        };
      }
      
      const docs = snapshot.docs;
      const oldest = docs[0].data().fetchedAt?.toMillis() || 0;
      const newest = docs[docs.length - 1].data().fetchedAt?.toMillis() || 0;
      
      return {
        count: snapshot.size,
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
      await db.collection(USERS_COLLECTION).doc(userId).set({
        ...data,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    } catch (error) {
      console.error('Error setting user profile:', error);
      throw error;
    }
  },

  // Get user profile
  getUserProfile: async (userId: string): Promise<Record<string, unknown> | undefined> => {
    try {
      const docSnap = await db.collection(USERS_COLLECTION).doc(userId).get();
      return docSnap.exists ? docSnap.data() : undefined;
    } catch (error) {
      console.error('Error getting user profile:', error);
      return undefined;
    }
  },
};
