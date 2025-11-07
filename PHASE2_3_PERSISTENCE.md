# Phase 2 & 3 Persistence - Implementation Guide

*Started: November 7, 2025*

## Overview

This document outlines the implementation of Phase 2 (Search History & Generated Content Archive) and Phase 3 (Chat History) persistence features.

## ✅ Completed

### 1. Type Definitions
**File:** `/types/index.ts`

Added interfaces for:
- `SearchHistory` - Track user searches
- `GeneratedContent` - Store generated blog posts, tweets, etc.
- `ChatConversation` - Chat session metadata
- `ChatMessageRecord` - Individual chat messages

### 2. Firestore Operations
**File:** `/lib/firebase/firestore-extended.ts`

Three new database modules:

#### `searchHistoryDb`
- `create()` - Save search query
- `getRecent()` - Get recent searches
- `getUniqueQueries()` - Get unique queries for suggestions
- `clearAll()` - Clear search history

#### `generatedContentDb`
- `create()` - Save generated content
- `get()` - Get single content item
- `getAll()` - Get all content for user
- `getByType()` - Filter by type (blog, twitter, etc.)
- `update()` - Update content
- `delete()` - Delete content

#### `chatHistoryDb`
- `createConversation()` - Start new chat
- `getConversation()` - Get conversation metadata
- `getAllConversations()` - List all chats
- `addMessage()` - Add message to chat
- `getMessages()` - Load chat messages
- `deleteConversation()` - Delete chat and messages
- `updateConversationTitle()` - Rename chat

## 📋 Remaining Work

### Phase 2A: Search History Integration

**1. Create Hook:** `/hooks/useSearchHistory.ts`
```typescript
export function useSearchHistory() {
  const { user } = useAuth();
  const [history, setHistory] = useState<SearchHistory[]>([]);
  
  // Load recent searches
  const loadHistory = async () => {
    if (!user?.uid) return;
    const searches = await searchHistoryDb.getRecent(user.uid);
    setHistory(searches);
  };
  
  // Add search
  const addSearch = async (query: string, resultCount?: number) => {
    if (!user?.uid) return;
    await searchHistoryDb.create(user.uid, { query, resultCount });
    await loadHistory();
  };
  
  return { history, addSearch, clearHistory };
}
```

**2. Update SearchSuggestions Component:**
- Show recent searches at top
- Add "Recent:" label
- Mix with API suggestions

**3. Dashboard Integration:**
- Call `addSearch()` after successful search
- Track result count

### Phase 2B: Generated Content Archive

**1. Create Hook:** `/hooks/useGeneratedContent.ts`
```typescript
export function useGeneratedContent() {
  const { user } = useAuth();
  const [contents, setContents] = useState<GeneratedContent[]>([]);
  
  // Load all content
  const loadContent = async () => {
    if (!user?.uid) return;
    const all = await generatedContentDb.getAll(user.uid);
    setContents(all);
  };
  
  // Save generated content
  const saveContent = async (data: CreateGeneratedContentData) => {
    if (!user?.uid) return null;
    const id = await generatedContentDb.create(user.uid, data);
    await loadContent();
    return id;
  };
  
  return { contents, saveContent, deleteContent };
}
```

**2. Create UI Component:** `/components/content/ContentArchive.tsx`
- List all generated content
- Filter by type (tabs)
- Preview and full view
- Edit/Delete actions
- Export functionality

**3. Generate Page Integration:**
- After generating content, prompt to save
- "Save to Archive" button
- Auto-save option in preferences

### Phase 3: Chat History

**1. Create Hook:** `/hooks/useChatHistory.ts`
```typescript
export function useChatHistory() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [currentConversation, setCurrentConversation] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  
  // Load conversations
  const loadConversations = async () => {
    if (!user?.uid) return;
    const convos = await chatHistoryDb.getAllConversations(user.uid);
    setConversations(convos);
  };
  
  // Start new conversation
  const createConversation = async (data: CreateChatConversationData) => {
    if (!user?.uid) return null;
    const id = await chatHistoryDb.createConversation(user.uid, data);
    setCurrentConversation(id);
    await loadConversations();
    return id;
  };
  
  // Load messages
  const loadMessages = async (conversationId: string) => {
    if (!user?.uid) return;
    const msgs = await chatHistoryDb.getMessages(user.uid, conversationId);
    setMessages(msgs);
    setCurrentConversation(conversationId);
  };
  
  // Add message
  const addMessage = async (
    conversationId: string,
    data: CreateChatMessageData
  ) => {
    if (!user?.uid) return;
    await chatHistoryDb.addMessage(user.uid, conversationId, data);
    await loadMessages(conversationId);
  };
  
  return {
    conversations,
    currentConversation,
    messages,
    createConversation,
    loadMessages,
    addMessage,
    deleteConversation,
  };
}
```

**2. Create UI Components:**

`/components/chat/ChatHistorySidebar.tsx`
- List of conversations
- "New Chat" button
- Search conversations
- Delete conversation

`/components/chat/ChatThread.tsx`
- Display messages in conversation
- Load conversation on select

**3. Chat Page Integration:**
- Check for existing conversation on load
- Create new conversation if none
- Save every message to Firestore
- Load conversation from URL param

## Firestore Security Rules

Update `/firestore.rules`:

```javascript
// Search History
match /users/{userId}/searchHistory/{searchId} {
  allow read, write: if isOwner(userId);
}

// Generated Content
match /users/{userId}/generatedContent/{contentId} {
  allow read, write: if isOwner(userId);
}

// Chat Conversations
match /users/{userId}/chatConversations/{conversationId} {
  allow read, write: if isOwner(userId);
  
  // Chat Messages
  match /messages/{messageId} {
    allow read, write: if isOwner(userId);
  }
}
```

## Data Structures

### Search History
```javascript
users/{userId}/searchHistory/{searchId}
{
  query: "React Hooks",
  timestamp: 1699478400000,
  resultCount: 25,
  videoIdsFound: ["abc123", "def456"]
}
```

### Generated Content
```javascript
users/{userId}/generatedContent/{contentId}
{
  projectId: "proj123", // optional
  type: "blog",
  title: "Understanding React Hooks",
  content: "...",
  topic: "React Hooks",
  videoIds: ["abc123", "def456"],
  customInstructions: "Make it beginner friendly",
  tokenCount: 2500,
  createdAt: 1699478400000,
  updatedAt: 1699478400000
}
```

### Chat Conversation
```javascript
users/{userId}/chatConversations/{conversationId}
{
  projectId: "proj123", // optional
  title: "Chat about React Hooks",
  topic: "React Hooks",
  videoIds: ["abc123", "def456"],
  messageCount: 15,
  createdAt: 1699478400000,
  updatedAt: 1699478400000,
  lastMessageAt: 1699478400000
}
```

### Chat Message
```javascript
users/{userId}/chatConversations/{conversationId}/messages/{messageId}
{
  role: "user" | "assistant",
  content: "What are React Hooks?",
  timestamp: 1699478400000,
  sources: [
    {
      videoId: "abc123",
      title: "React Hooks Tutorial",
      timestamp: "5:30",
      excerpt: "..."
    }
  ]
}
```

## Implementation Priority

### High Priority (Do First)
1. **Chat History** - Most immediate user value
   - Users lose chat context on refresh
   - Hook + basic UI integration

2. **Search History** - Quick win
   - Improves search experience
   - Simple to implement

### Medium Priority
3. **Generated Content Archive** - Nice to have
   - Users can regenerate content
   - More complex UI needed

## Testing Checklist

### Search History
- [ ] Search saves to history
- [ ] Recent searches show in suggestions
- [ ] Duplicates handled correctly
- [ ] Clear history works
- [ ] Private to user

### Generated Content
- [ ] Content saves after generation
- [ ] List view shows all content
- [ ] Filter by type works
- [ ] Edit/delete works
- [ ] Export functionality

### Chat History
- [ ] New conversation creates in Firestore
- [ ] Messages save on send
- [ ] Load conversation restores messages
- [ ] List shows all conversations
- [ ] Delete removes conversation + messages
- [ ] Private to user

## Quick Start Guide

### 1. Deploy Firestore Rules
```bash
firebase deploy --only firestore:rules
```

### 2. Implement Chat History (Highest Priority)

In `/app/chat/page.tsx`:
```typescript
import { useChatHistory } from '@/hooks/useChatHistory';

const { 
  currentConversation, 
  messages, 
  createConversation, 
  addMessage 
} = useChatHistory();

// On mount: create or load conversation
useEffect(() => {
  if (!currentConversation && selectedVideos.length > 0) {
    createConversation({
      title: `Chat about ${topic}`,
      topic,
      videoIds: selectedVideos.map(v => v.id),
    });
  }
}, []);

// When sending message:
await addMessage(currentConversation, {
  role: 'user',
  content: userMessage,
});

// When receiving response:
await addMessage(currentConversation, {
  role: 'assistant',
  content: aiResponse,
  sources: extractedSources,
});
```

### 3. Implement Search History

In `/app/dashboard/page.tsx`:
```typescript
import { useSearchHistory } from '@/hooks/useSearchHistory';

const { addSearch } = useSearchHistory();

// After successful search:
await addSearch(searchQuery, results.length);
```

## Benefits

✅ **Search History**
- Better autocomplete suggestions
- Track popular searches
- Resume previous searches

✅ **Content Archive**
- Access previously generated content
- Compare different versions
- Export and reuse

✅ **Chat History**
- Resume conversations
- Reference previous answers
- Build knowledge over time

## Files Created

- `/types/index.ts` (extended)
- `/lib/firebase/firestore-extended.ts` (new)
- `PHASE2_3_PERSISTENCE.md` (this file)

## Next Steps

1. Update Firestore rules
2. Create hooks (use examples above)
3. Integrate into existing pages
4. Test with real data
5. Add UI for browsing history

---

**Status:** Foundation Complete ✅
**Remaining:** Hooks + UI Integration
**Estimated Time:** 4-6 hours for full implementation
