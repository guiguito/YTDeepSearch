# YouTube Deep Search - Product Requirements Document

## Overview
An intelligent YouTube video learning application that helps users curate, analyze, and interact with video content through AI-powered selection, content generation, and conversational interfaces.

## Functional Requirements

### Core User Flow
1. User indicates what they want to learn about
2. System triggers YouTube video search with automatic smart selection of best videos
3. User can refine selection manually (search more, add videos)
4. User chooses final action: Generate a report OR chat with the videos

---

## Detailed Feature Requirements

### 1. Main Search Page
**Purpose**: Entry point for the learning journey

**Features**:
- Input field for user to enter learning topic/subject
- "Launch Search" button to trigger the flow
- Clean, focused UI to minimize friction

---

### 2. Smart Selection Dashboard
**Purpose**: Central hub for video curation and selection

**Layout Structure** (top to bottom):

#### 2.1 Video Selection Area (Top)
- Display selected videos in a prominent collection
- Each video shows: thumbnail, title, duration, channel name
- Allow removal of videos from selection
- Prevent duplicate additions
- Show count of selected videos
- Visual indication of AI-selected vs manually-added videos

#### 2.2 Search Input
- Pre-filled with the initial topic from main page
- Allows users to modify and re-search
- Clear/reset functionality

#### 2.3 Search Recommendations
- AI-generated suggestions for related/refined searches
- Clickable chips/buttons to trigger recommended searches
- Examples: "Focus on beginners", "Advanced techniques", "Practical examples"

#### 2.4 YouTube Search Results
- Display minimum 10 videos per page
- Each video card shows:
  - Thumbnail
  - Title
  - Channel name
  - View count
  - Duration
  - Description preview
  - "Add to Selection" button
  - "View Details" button
  - "Play Video" option

#### 2.5 Load More CTA
- Button to fetch additional search results
- Pagination support
- Loading states during fetch

---

### 3. Smart AI Video Selection
**Purpose**: Automatically identify and select the most relevant/quality videos

**Selection Criteria**:
- Video descriptions analysis
- Comments and reviews sentiment
- Channel statistics and authority
- Relevance to search topic
- Content quality indicators

**Behavior**:
- Runs automatically when search results are loaded
- Adds 3-5 best videos to selection automatically
- User can see which videos were AI-selected
- Transparent reasoning (optional: show why videos were selected)

---

### 4. Video Management Features

#### 4.1 Adding Videos
- From search results (click "Add to Selection")
- By entering YouTube URL directly
- Duplicate prevention (already selected videos can't be added again)

#### 4.2 Video Details
- Modal/expanded view showing:
  - Full description
  - Channel information
  - Statistics (views, likes, comments count)
  - Embedded video player
  - Transcript preview (if available)

#### 4.3 Video Playback
- In-app video player
- Or open in YouTube (user preference)

---

### 5. Content Generation Feature
**Purpose**: Create comprehensive reports/summaries from selected videos

**Workflow**:
1. User clicks "Generate Report" button
2. System fetches all video transcripts
3. AI analyzes transcripts + video metadata (titles, descriptions)
4. Generates structured content:
   - Executive summary
   - Key concepts and topics
   - Detailed insights from each video
   - Synthesis across videos
   - Resources and references

**Output Format**:
- Markdown or rich text
- Downloadable (PDF, MD)
- Shareable link (optional)

---

### 6. Chat with Videos Feature
**Purpose**: Interactive Q&A interface for deep exploration

**Workflow**:
1. User clicks "Chat with Videos" button
2. System loads all video transcripts as context
3. Chat interface opens with:
   - Message input
   - Chat history
   - Context indicator (which videos are loaded)
   - Ability to cite specific videos in responses

**Chat Capabilities**:
- Ask questions about video content
- Request comparisons between videos
- Deep dive into specific topics
- Get timestamps/references to specific videos
- Follow-up questions with context retention

---

### 7. Video Transcript Management

#### 7.1 Transcript Fetching
- Fetch transcripts from YouTube API
- Fallback to third-party transcript services if needed
- Handle videos without transcripts gracefully

#### 7.2 Persistent Caching
- Store transcripts in local database
- Cache keyed by video ID
- Include metadata: fetch timestamp, video details
- Prevent redundant API calls
- Cache invalidation strategy (optional: TTL-based)

**Cache Schema**:
```
{
  videoId: string
  transcript: string
  title: string
  description: string
  channelName: string
  duration: number
  fetchedAt: timestamp
  language: string
}
```

---

### 8. Search Refinement
- Users can run new searches anytime
- Click recommended searches
- Modify search query manually
- Search history (optional enhancement)
- Results append or replace based on user intent

---

## Technical Requirements

### Tech Stack

#### Frontend & Backend
- **Framework**: Next.js with TypeScript
- **Styling**: TailwindCSS + shadcn/ui components
- **State Management**: React hooks + Context API (or Zustand if needed)

#### AI Integration
- **SDK**: GenKit SDK
- **Models**: 
  - Primary: Gemini 2.5 Flash
  - Fallback/Advanced: Gemini 2.5 Pro (switchable)
- **Context Strategy**: Leverage large context windows for transcript processing

#### Data Storage
- **Database**: Simple DB (SQLite for local, or lightweight cloud solution)
- **Purpose**: 
  - Transcript caching
  - User sessions (optional)
  - Search history (optional)

#### External APIs
- **YouTube Data API v3**:
  - Video search
  - Video details
  - Channel statistics
  - Captions/transcripts

---

## Non-Functional Requirements

### Performance
- Search results load within 2-3 seconds
- AI selection completes within 5 seconds
- Chat responses within 3-5 seconds
- Smooth pagination and infinite scroll

### Scalability
- Handle 50+ videos in selection
- Transcript cache grows efficiently
- Context management for large transcript volumes

### User Experience
- Responsive design (mobile, tablet, desktop)
- Loading states for all async operations
- Error handling with user-friendly messages
- Intuitive navigation
- Keyboard shortcuts (optional)

### Security & Privacy
- API key management (environment variables)
- Rate limiting for API calls
- No storage of personal data (unless user accounts added)
- Secure transcript caching

---

## Future Enhancements (Out of Scope for MVP)
- User accounts and saved collections
- Collaborative playlists
- Export to various formats
- Integration with note-taking apps
- Browser extension
- Mobile app
- Multi-language support
- Audio-only mode for podcasts

---

## Success Metrics
- Time from search to curated selection
- Accuracy of AI video selection (user acceptance rate)
- User engagement with chat vs content generation
- Transcript cache hit rate
- User satisfaction scores

---

## Technical Constraints
- YouTube API quota limits (10,000 units/day free tier)
- Gemini API rate limits and token costs
- Context window limits (even with large windows)
- Transcript availability (not all videos have transcripts)

---

## Development Phases

### Phase 1: Core Search & Selection
- Main search page
- YouTube API integration
- Search results display
- Manual video selection
- Basic dashboard layout

### Phase 2: AI-Powered Features
- GenKit SDK integration
- Smart video selection
- Search recommendations
- Transcript fetching and caching

### Phase 3: Content Generation
- Report generation feature
- Transcript-based analysis
- Output formatting and export

### Phase 4: Chat Interface
- Chat UI implementation
- Context-aware Q&A
- Citation and referencing
- Model switching (Flash/Pro)

### Phase 5: Polish & Optimization
- UI/UX refinements
- Performance optimization
- Error handling
- Testing and bug fixes

---

## Open Questions
1. Database choice: SQLite vs PostgreSQL vs other?
2. Authentication: Required for MVP or defer?
3. Transcript service: YouTube only or third-party backup?
4. Deployment platform: Vercel, AWS, other?
5. Cost management: API usage limits and billing alerts?
