# Project Auto-Save and Chat Persistence

## Overview
This document describes the implementation of automatic project creation and chat conversation persistence tied to projects.

## Features Implemented

### 1. **Automatic Project Creation**
When a user searches from the landing page and selects their first video, a project is automatically created with:
- Project name: The search topic
- Topic: The search query
- Video IDs: Selected videos
- Auto-update: As videos are added/removed, the project updates

**Implementation:**
- Added `currentProjectId` and `currentProjectName` to `AppContext` (global state)
- Dashboard automatically creates a project when the first video is selected
- Project updates automatically when videos are added/removed via the "Update Project" button

**Files Modified:**
- `lib/context/AppContext.tsx` - Added project tracking state
- `app/dashboard/page.tsx` - Added auto-save logic on first video selection

### 2. **Project-Based Chat Persistence**
Each project has **one** chat conversation that persists across navigation:
- When you open chat in a project, it finds or creates a conversation linked to that project
- Navigate away and come back → your chat history is restored
- Each project maintains its own separate chat conversation

**Implementation:**
- Added `getConversationByProjectId()` method to `chatHistoryDb` in Firestore
- Added `getOrCreateConversationByProjectId()` method to `useChatHistory` hook
- Modified `ChatTab` to use project-based conversations instead of creating new ones

**Files Modified:**
- `lib/firebase/firestore-extended.ts` - Added method to find conversations by projectId
- `hooks/useChatHistory.ts` - Added helper to get or create conversation by projectId
- `components/create/ChatTab.tsx` - Updated to use project-based conversations

## User Flow

### Starting a New Search
1. User enters a search topic on landing page (e.g., "React Hooks")
2. User is taken to dashboard with search results
3. User selects first video → **Project automatically created** with name "React Hooks"
4. User can continue selecting more videos
5. Project automatically updates as videos are added/removed

### Using Chat
1. User navigates to Chat tab in `/create` page
2. System checks if project has an existing conversation
   - **If exists**: Loads that conversation and all message history
   - **If new**: Creates a new conversation linked to the project
3. User chats with AI about the videos
4. User navigates away (e.g., to Generate tab)
5. User returns to Chat tab → **All messages are restored**

### Loading Existing Projects
1. User opens an existing project from "Recent Projects"
2. Project loads with all previously selected videos
3. User opens Chat tab → Previous chat conversation is automatically restored

## Database Schema

### Project Structure
```typescript
Project {
  id: string;
  name: string;           // e.g., "React Hooks"
  topic: string;          // Search query
  videoIds: string[];     // Selected video IDs
  userId: string;
  createdAt: number;
  updatedAt: number;
  lastAccessedAt: number;
  // ... other fields
}
```

### Chat Conversation Structure
```typescript
ChatConversation {
  id: string;
  userId: string;
  projectId?: string;     // 🔑 Links conversation to project
  title: string;
  topic: string;
  videoIds: string[];
  messageCount: number;
  createdAt: number;
  updatedAt: number;
  lastMessageAt: number;
}
```

### Chat Message Structure
```typescript
ChatMessageRecord {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  sources?: {...}[];
}
```

## Key Implementation Details

### AppContext (Global State)
The `AppContext` now tracks:
- `currentProjectId` - ID of the currently active project
- `currentProjectName` - Name of the current project
- These are cleared when `clearAll()` is called (navigating home)

### Auto-Save Logic
Located in `app/dashboard/page.tsx`:
```typescript
// Auto-save when first video is selected
useEffect(() => {
  if (selectedVideos.length === 1 && !currentProjectId && topic) {
    const projectId = await createProject({...});
    setCurrentProjectId(projectId);
    setCurrentProjectName(topic);
  }
}, [selectedVideos.length, currentProjectId, topic]);
```

### Chat Restoration Logic
Located in `components/create/ChatTab.tsx`:
```typescript
// Load/create conversation based on projectId
useEffect(() => {
  if (!currentConversation && currentProjectId && topic) {
    await getOrCreateConversationByProjectId(currentProjectId, {
      title: `Chat about ${topic}`,
      topic,
      videoIds: selectedVideos.map(v => v.id),
    });
  }
}, [currentProjectId, topic]);
```

## Benefits

1. **Seamless Experience**: Users don't need to manually save projects
2. **Chat Continuity**: One conversation per project, always restored
3. **Data Organization**: Clear relationship between projects and conversations
4. **No Data Loss**: Navigating away doesn't lose chat history

## Edge Cases Handled

1. **Multiple tabs open**: Project state is in AppContext, shared across components
2. **Loading existing project**: Project loads → sets `currentProjectId` → chat restores
3. **Starting new search**: Clears old project → creates new one on first video selection
4. **No videos selected**: Project not created until at least one video is selected

## Testing Checklist

- [x] Search from landing page
- [x] First video selection creates project automatically
- [x] Additional videos update the project
- [x] Chat creates conversation linked to project
- [x] Navigate away from chat and back → messages restored
- [x] Load existing project → chat history restored
- [x] Start new search → creates new project with new chat

## Future Enhancements

Possible improvements:
1. Show chat history in project list (message count, last message preview)
2. Allow multiple conversations per project (conversation sidebar)
3. Export chat conversations
4. Search within chat history
5. Pin important messages
