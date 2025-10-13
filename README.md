# YouTube Deep Search

An intelligent YouTube video learning application that helps users curate, analyze, and interact with video content through AI-powered selection, content generation, and conversational interfaces.

## 🎯 Features

- **Smart Video Search**: YouTube integration with intelligent video discovery
- **AI-Powered Selection**: Automatically select the best videos based on quality, relevance, and channel authority
- **Transcript Caching**: Persistent storage of video transcripts for fast access
- **Content Generation**: Generate comprehensive reports from selected videos
- **Interactive Chat**: Ask questions about video content with context-aware AI
- **Search Recommendations**: Get AI-generated suggestions for related searches

## 🏗️ Project Status

### ✅ Complete (Backend Infrastructure)
- Next.js 15 + TypeScript setup
- SQLite database with transcript caching
- YouTube API integration
- GenKit AI services (Gemini 2.5 Flash/Pro)
- All API routes implemented
- Complete type system

### 🚧 In Progress (Frontend)
- Main search page UI
- Smart selection dashboard
- Video management components
- Content generation interface
- Chat interface

See **[SETUP.md](./SETUP.md)** for detailed setup instructions and architecture.

See **[prds.md](./prds.md)** for full product requirements.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- YouTube Data API v3 key
- Google AI (Gemini) API key

### Installation

```bash
# Install dependencies
npm install

# Configure environment variables
cp .env.local.example .env.local
# Edit .env.local and add your API keys

# Run development server
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000)

## 🔑 API Keys

### YouTube Data API v3
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Enable "YouTube Data API v3"
3. Create API Key
4. Add to `.env.local` as `YOUTUBE_API_KEY`

### Google AI (Gemini)
1. Go to [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Get API Key
3. Add to `.env.local` as `GOOGLE_AI_API_KEY`

## 🛠️ Tech Stack

- **Framework**: Next.js 15 with App Router
- **Language**: TypeScript
- **Styling**: TailwindCSS + shadcn/ui
- **Database**: SQLite (better-sqlite3)
- **AI**: GenKit SDK with Google Gemini
- **APIs**: YouTube Data API v3

## 📁 Project Structure

```
├── app/
│   ├── api/              # API routes
│   └── page.tsx          # Frontend pages
├── components/           # React components
├── lib/
│   ├── ai/              # GenKit AI services
│   ├── db/              # Database layer
│   └── services/        # Business logic
├── types/               # TypeScript definitions
├── data/                # SQLite database
└── prds.md              # Product requirements
```

## 📚 Documentation

- **[SETUP.md](./SETUP.md)** - Complete setup guide and architecture overview
- **[prds.md](./prds.md)** - Detailed product requirements and features

## 🧪 Development

```bash
# Run dev server
npm run dev

# Build for production
npm run build

# Type check
npx tsc --noEmit

# Lint
npm run lint
```

## 📝 License

MIT
