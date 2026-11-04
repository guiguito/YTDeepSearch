# YouTube Deep Search

An intelligent YouTube video learning application that helps users curate, analyze, and interact with video content through AI-powered selection, content generation, and conversational interfaces.

## 🎯 Features

- **Smart Video Search**: YouTube integration with intelligent video discovery
- **AI-Powered Selection**: Automatically select the best videos based on quality, relevance, and channel authority
- **Cloud Transcript Caching**: Firestore-powered persistent storage for fast access
- **User Authentication**: Secure Google Sign-In with Firebase Auth
- **Content Generation**: Generate comprehensive reports from selected videos
- **Interactive Chat**: Ask questions about video content with context-aware AI
- **Search Recommendations**: Get AI-generated suggestions for related searches

## 🏗️ Project Status

### ✅ Complete
- Next.js 15 + TypeScript setup
- Firebase Authentication with Google Sign-In
- Firestore database with cloud transcript caching
- YouTube API integration
- GenKit AI services via OpenRouter
- All API routes implemented
- Complete type system
- Responsive UI with auth components

### 🚀 Ready for Production
- Firebase App Hosting deployment ready
- Security rules configured
- User data persistence (selections, documents, chats)

See **[FIREBASE_QUICKSTART.md](./docs/FIREBASE_QUICKSTART.md)** for Firebase setup (15 min).

See **[FIREBASE_MIGRATION.md](./docs/FIREBASE_MIGRATION.md)** for complete migration guide.

See **[prds.md](./prds.md)** for full product requirements.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- Firebase account (free tier works)
- YouTube Data API v3 key
- OpenRouter API key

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

## 🔑 Setup

### 1. Firebase Setup
Follow **[FIREBASE_QUICKSTART.md](./docs/FIREBASE_QUICKSTART.md)** for:
- Firebase project creation
- Authentication setup
- Firestore configuration

### 2. API Keys

**YouTube Data API v3**
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Enable "YouTube Data API v3"
3. Create API Key
4. Add to `.env.local` as `YOUTUBE_API_KEY`

**OpenRouter**
1. Create a key at [openrouter.ai/keys](https://openrouter.ai/keys)
2. Add to `.env.local` as `OPENROUTER_API_KEY`, plus `OPENROUTER_MODEL` (text) and `OPENROUTER_MODEL_IMAGE` (illustrations)

## 🛠️ Tech Stack

- **Framework**: Next.js 15 with App Router
- **Language**: TypeScript
- **Styling**: TailwindCSS + shadcn/ui
- **Backend**: Firebase App Hosting
- **Database**: Cloud Firestore
- **Authentication**: Firebase Auth (Google Sign-In)
- **AI**: GenKit SDK (compat-oai plugin) on OpenRouter
- **APIs**: YouTube Data API v3

## 📁 Project Structure

```
├── app/
│   ├── api/              # API routes
│   └── page.tsx          # Frontend pages
├── components/
│   ├── auth/            # Authentication components
│   └── ui/              # UI components
├── lib/
│   ├── ai/              # GenKit AI services
│   ├── firebase/        # Firebase config & services
│   ├── context/         # React contexts (Auth, App)
│   └── services/        # Business logic
├── types/               # TypeScript definitions
├── firestore.rules      # Security rules
└── apphosting.yaml      # App Hosting config
```

## 📚 Documentation

- **[FIREBASE_QUICKSTART.md](./docs/FIREBASE_QUICKSTART.md)** - Quick 15-min Firebase setup
- **[FIREBASE_MIGRATION.md](./docs/FIREBASE_MIGRATION.md)** - Complete migration guide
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
