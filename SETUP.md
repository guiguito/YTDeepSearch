> **Outdated.** This describes the former web app. See [README.md](README.md).

# YouTube Deep Search - Setup Guide

## What's Been Built

We've successfully created the foundational infrastructure for your YouTube Deep Search application. Here's what's complete:

### ✅ Core Infrastructure (100% Complete)

#### 1. Project Setup
- Next.js 15 with TypeScript
- TailwindCSS + shadcn/ui components
- SQLite database for transcript caching
- Environment configuration

#### 2. Database Layer
- **SQLite database** (`lib/db/index.ts`)
  - Transcript caching with full CRUD operations
  - Automatic WAL mode for performance
  - Cache statistics and cleanup utilities

#### 3. Service Layer
- **YouTube API Service** (`lib/services/youtube.ts`)
  - Video search with pagination
  - Video details fetching
  - Channel statistics
  - URL parsing utilities

- **Transcript Service** (`lib/services/transcript.ts`)
  - Transcript fetching with caching
  - Batch transcript operations
  - Transcript search functionality
  - Format utilities

#### 4. AI Services (GenKit SDK)
- **Configuration** (`lib/ai/config.ts`)
  - Model switching capability
  - Preset configurations

- **Smart Selection** (`lib/ai/smart-selection.ts`)
  - AI-powered video analysis
  - Quality and relevance scoring
  - Automatic best video selection

- **Recommendations** (`lib/ai/recommendations.ts`)
  - Search query suggestions
  - Topic-based recommendations

- **Content Generation** (`lib/ai/content-generation.ts`)
  - Report generation from videos
  - Markdown formatting
  - Source citation

- **Chat** (`lib/ai/chat.ts`)
  - Context-aware Q&A
  - Video content referencing
  - Conversation history support

#### 5. API Routes
All routes are RESTful and return standardized JSON responses:

- `POST /api/search` - YouTube video search
- `POST /api/smart-select` - AI video analysis and selection
- `POST /api/recommendations` - Search recommendations
- `POST /api/transcripts` - Fetch video transcripts
- `POST /api/generate` - Generate content reports
- `POST /api/chat` - Chat with video content

#### 6. Type System
- Complete TypeScript definitions (`types/index.ts`)
- Type-safe API responses
- Comprehensive interfaces for all data structures

### 🚧 Next Steps (Frontend Development)

The backend is complete! Now you need to build the frontend UI:

1. **Main Search Page** - Entry point with search input
2. **Smart Selection Dashboard** - Video curation interface
3. **Video Management** - Add/remove, details, playback
4. **Content Generation UI** - Report display
5. **Chat Interface** - Interactive Q&A
6. **Loading States & Error Handling**

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Edit `.env.local` and add your API keys:

```env
# Get from: https://console.cloud.google.com/
YOUTUBE_API_KEY=your_youtube_api_key_here

# Get from: https://openrouter.ai/keys
OPENROUTER_API_KEY=your_openrouter_key_here
OPENROUTER_MODEL=deepseek/deepseek-v4.1-flash-1017
OPENROUTER_MODEL_IMAGE=black-forest-labs/flux-3-image-klein

# Database path (default is fine)
DATABASE_PATH=./data/youtube-deep-search.db

```

### 3. Get API Keys

#### YouTube Data API v3
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable "YouTube Data API v3"
4. Create credentials (API Key)
5. Copy the API key to `.env.local`

#### OpenRouter
1. Create a key at [openrouter.ai/keys](https://openrouter.ai/keys)
2. Copy it to `.env.local` as `OPENROUTER_API_KEY`

### 4. Run Development Server
```bash
npm run dev
```

Visit `http://localhost:3000`

## Project Structure

```
├── app/
│   ├── api/                 # API routes
│   │   ├── search/         # Video search
│   │   ├── smart-select/   # AI video selection
│   │   ├── recommendations/# Search suggestions
│   │   ├── transcripts/    # Transcript fetching
│   │   ├── generate/       # Content generation
│   │   └── chat/           # Chat interface
│   ├── page.tsx            # Main search page (to build)
│   └── dashboard/          # Dashboard page (to build)
│
├── components/
│   └── ui/                 # shadcn components
│
├── lib/
│   ├── ai/                 # GenKit AI services
│   │   ├── config.ts
│   │   ├── smart-selection.ts
│   │   ├── recommendations.ts
│   │   ├── content-generation.ts
│   │   └── chat.ts
│   ├── db/                 # Database
│   │   └── index.ts
│   └── services/           # Business logic
│       ├── youtube.ts
│       └── transcript.ts
│
├── types/                  # TypeScript definitions
│   └── index.ts
│
├── data/                   # SQLite database (auto-created)
│
├── prds.md                 # Product requirements
└── SETUP.md                # This file
```

## Testing the Backend

You can test the API endpoints using curl or Postman:

### Search Videos
```bash
curl "http://localhost:3000/api/search?q=react+hooks&maxResults=10"
```

### Smart Select (requires video data)
```bash
curl -X POST http://localhost:3000/api/smart-select \
  -H "Content-Type: application/json" \
  -d '{"videos": [...], "topic": "React Hooks"}'
```

## Development Workflow

1. **Start with the main search page** (`app/page.tsx`)
   - Create search input UI
   - Connect to `/api/search`
   - Navigate to dashboard with results

2. **Build the dashboard** (`app/dashboard/page.tsx`)
   - Display search results
   - Show selected videos
   - Connect to `/api/smart-select` for AI selection
   - Add video management

3. **Add content generation & chat**
   - Create generation page
   - Create chat page
   - Connect to respective APIs

## Useful Commands

```bash
# Development
npm run dev

# Build for production
npm run build

# Start production server
npm start

# Lint code
npm run lint

# Type check
npx tsc --noEmit
```

## Database Management

The SQLite database is automatically created in `data/youtube-deep-search.db`.

To inspect it:
```bash
sqlite3 data/youtube-deep-search.db
```

Common queries:
```sql
-- View all cached transcripts
SELECT video_id, title, channel_name FROM transcripts;

-- Check cache size
SELECT COUNT(*) FROM transcripts;

-- Clear cache
DELETE FROM transcripts;
```

## Troubleshooting

### Database Issues
- Delete `data/youtube-deep-search.db` to reset
- Check file permissions on `data/` directory

### API Key Issues
- Verify keys in `.env.local`
- Restart dev server after changing env vars
- Check API quotas in respective consoles

### GenKit Issues
- Ensure `OPENROUTER_API_KEY` is set
- Try switching between flash and pro models
- Check OpenRouter credits and rate limits

## Next: Building the Frontend

Check `prds.md` for detailed UI requirements. Start with:

1. Create `app/page.tsx` (main search page)
2. Create `app/dashboard/page.tsx` (selection dashboard)
3. Add client-side state management
4. Implement video components
5. Add content generation and chat pages

Good luck! 🚀
