import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { DbTranscript } from '@/types';

const DB_PATH = process.env.DATABASE_PATH || './data/youtube-deep-search.db';

// Ensure the data directory exists
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// Initialize database connection
const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent access
db.pragma('journal_mode = WAL');

// Create tables
const initDb = () => {
  // Transcripts table
  db.exec(`
    CREATE TABLE IF NOT EXISTS transcripts (
      video_id TEXT PRIMARY KEY,
      transcript TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      channel_name TEXT NOT NULL,
      duration TEXT NOT NULL,
      fetched_at INTEGER NOT NULL,
      language TEXT NOT NULL
    )
  `);

  // Create index on fetched_at for cache invalidation queries
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_fetched_at ON transcripts(fetched_at)
  `);

  console.log('Database initialized successfully');
};

// Initialize database on module load
initDb();

// Transcript operations
export const transcriptDb = {
  // Get transcript by video ID
  get: (videoId: string): DbTranscript | undefined => {
    const stmt = db.prepare('SELECT * FROM transcripts WHERE video_id = ?');
    return stmt.get(videoId) as DbTranscript | undefined;
  },

  // Insert or update transcript
  upsert: (transcript: DbTranscript): void => {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO transcripts 
      (video_id, transcript, title, description, channel_name, duration, fetched_at, language)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      transcript.video_id,
      transcript.transcript,
      transcript.title,
      transcript.description || '',
      transcript.channel_name,
      transcript.duration,
      transcript.fetched_at,
      transcript.language
    );
  },

  // Get multiple transcripts
  getMany: (videoIds: string[]): DbTranscript[] => {
    if (videoIds.length === 0) return [];
    
    const placeholders = videoIds.map(() => '?').join(',');
    const stmt = db.prepare(`SELECT * FROM transcripts WHERE video_id IN (${placeholders})`);
    return stmt.all(...videoIds) as DbTranscript[];
  },

  // Delete transcript
  delete: (videoId: string): void => {
    const stmt = db.prepare('DELETE FROM transcripts WHERE video_id = ?');
    stmt.run(videoId);
  },

  // Clear old cache entries (older than specified days)
  clearOldCache: (daysOld: number): number => {
    const cutoffTime = Date.now() - (daysOld * 24 * 60 * 60 * 1000);
    const stmt = db.prepare('DELETE FROM transcripts WHERE fetched_at < ?');
    const result = stmt.run(cutoffTime);
    return result.changes;
  },

  // Get cache statistics
  getStats: (): { count: number; oldestEntry: number; newestEntry: number } => {
    const stats = db.prepare(`
      SELECT 
        COUNT(*) as count,
        MIN(fetched_at) as oldest,
        MAX(fetched_at) as newest
      FROM transcripts
    `).get() as { count: number; oldest: number; newest: number };

    return {
      count: stats.count,
      oldestEntry: stats.oldest,
      newestEntry: stats.newest,
    };
  },
};

// Export database instance for advanced use cases
export { db };

// Cleanup on process exit
process.on('exit', () => {
  db.close();
});

process.on('SIGINT', () => {
  db.close();
  process.exit(0);
});
