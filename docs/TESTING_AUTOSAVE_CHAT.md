# Testing Guide: Auto-Save & Chat Persistence

## Important Prerequisites

### ⚠️ **You MUST be logged in for these features to work!**

Both features require Firebase authentication:
- **Auto-save projects** → Requires authentication to save to Firestore
- **Chat persistence** → Requires authentication to save conversations

If you're not logged in, you'll see console logs indicating the user is not authenticated.

## Test 1: Auto-Save Project

### Steps:
1. **Make sure you're logged in** (check top-right corner for user menu)
2. Go to the landing page (`/`)
3. Enter a search query (e.g., "React Hooks")
4. Click "Start Learning"
5. Wait for search results to load
6. **Wait for AI to auto-select videos** (or manually select any video)
   - The AI usually selects 3 videos automatically
   - Auto-save triggers as soon as videos are selected

### Expected Results:
- Open browser console (F12)
- You should see console logs:
  ```
  Auto-save check: {
    videosLength: 3,  // or however many videos were selected
    currentProjectId: null,
    topic: "React Hooks",
    isLoggedIn: true
  }
  Creating auto-save project...
  Project created successfully: <projectId>
  ```
  - Note: You may see multiple "Auto-save check" logs as videos are being added
  - Only one "Creating auto-save project..." should appear
- A toast notification appears: "Project created automatically"
- The "Save Project" button changes to "Update Project"

### If It Doesn't Work:
Check console for:
- `isLoggedIn: false` → **You need to log in first!**
- `currentProjectId: <someId>` → Project already exists, auto-save won't trigger again
- Errors about Firestore → Check Firebase configuration

---

## Test 2: Chat Persistence

### Steps:
1. **Make sure you're logged in**
2. Complete Test 1 first (create a project with selected videos)
3. Click "Chat with Videos" button to go to `/create?tab=chat`
4. Wait for chat to load

### Expected Results - First Time:
- Open browser console
- You should see:
  ```
  ChatTab initConversation check: {
    hasConversation: false,
    videosLength: 1+,
    topic: "React Hooks",
    projectId: "<projectId>"
  }
  Initializing conversation for project: <projectId>
  getOrCreateConversationByProjectId called: { projectId: "...", userId: "..." }
  Looking for existing conversation...
  No existing conversation, creating new one...
  Created new conversation: <conversationId>
  Conversation initialized: <conversationId>
  ```

### Test Chat Persistence:
1. Send a message in the chat (e.g., "What are React Hooks?")
2. Wait for AI response
3. Navigate away: Click "Generate" tab
4. Navigate back: Click "Chat" tab

### Expected Results - Returning to Chat:
- Console logs:
  ```
  ChatTab initConversation check: {
    hasConversation: false,  // initially
    ...
  }
  getOrCreateConversationByProjectId called: ...
  Looking for existing conversation...
  Found existing conversation: <conversationId>
  ```
- **Your previous messages are restored!**
- The chat history shows all your previous messages

### If It Doesn't Work:
Check console for:
- `userId: undefined` → **You need to log in!**
- `projectId: null` → Project wasn't created, go back to Test 1
- `hasConversation: true` but no messages → Check if messages were actually saved
- Firestore errors → Check Firebase rules/configuration

---

## Test 3: Load Existing Project

### Steps:
1. Complete Tests 1 & 2 (you have a project with chat history)
2. Navigate back to home page (`/`)
3. Look for "Recent Projects" section (only visible when logged in)
4. Click on your recently created project

### Expected Results:
- Project loads with all previously selected videos
- Open chat tab → Previous chat history is restored
- Console shows "Found existing conversation"

---

## Debugging Checklist

If features aren't working, check these in order:

### 1. Authentication
```javascript
// Check in console:
// On any page, type:
console.log('User logged in:', !!firebase.auth().currentUser)
```
- If `false` → Log in via the UI

### 2. Project Creation
```javascript
// After selecting first video, check console for:
"Auto-save check: { ... isLoggedIn: true ... }"
"Project created successfully: <id>"
```
- If you don't see these logs → Check if `selectedVideos` array has items

### 3. Chat Persistence
```javascript
// When opening chat, check console for:
"ChatTab initConversation check: { projectId: '<id>', ... }"
"getOrCreateConversationByProjectId called: ..."
```
- If `projectId` is `null` → Project wasn't created
- If `userId` is `undefined` → User not logged in

### 4. Firestore Connection
- Check Network tab in DevTools
- Look for requests to `firestore.googleapis.com`
- Check for 403/401 errors (authentication issues)
- Check for 400 errors (data validation issues)

---

## Common Issues & Solutions

### Issue: "Please log in to save projects" toast
**Solution:** Click the login button in top-right corner

### Issue: No console logs appear
**Solution:** 
1. Hard refresh the page (Cmd+Shift+R or Ctrl+Shift+R)
2. Make sure you restarted the dev server after changes
3. Clear browser cache

### Issue: Auto-save doesn't trigger
**Possible causes:**
1. Not logged in
2. Already have a project (check `currentProjectId`)
3. No topic set (shouldn't happen if coming from search)
4. Selected more than 1 video at once (only triggers on first video)

### Issue: Chat doesn't persist
**Possible causes:**
1. Not logged in
2. No project ID (auto-save didn't work)
3. Messages not being saved (check Firestore rules)
4. Conversation not linked to project

---

## Success Criteria

✅ **Auto-Save Working:**
- Toast appears: "Project created automatically"
- Console log: "Project created successfully"
- Button changes from "Save Project" to "Update Project"

✅ **Chat Persistence Working:**
- Console log: "Created new conversation" (first time)
- Console log: "Found existing conversation" (returning)
- Chat messages appear when navigating back to chat tab
- New messages are appended to existing conversation

---

## Next Steps After Testing

Once both features work:
1. Remove console.log statements for production (optional)
2. Test with multiple projects
3. Test with longer chat conversations
4. Test navigation patterns (home → dashboard → chat → generate → chat)
5. Test with browser refresh (should maintain state via Firestore)
