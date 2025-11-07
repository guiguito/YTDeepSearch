# Testing Guide - Phase 2 & 3 Features

This guide helps you test the newly integrated chat history and search history features.

## ✅ Build Status

**Build:** ✅ PASSED  
**Warnings:** Only unused imports (non-critical)  
**Ready for Testing:** YES

---

## 🧪 Testing Checklist

### 1. Chat History Testing

#### Test 1.1: Create New Conversation
**Steps:**
1. Start the dev server: `npm run dev`
2. Navigate to dashboard and select some videos
3. Click on "Chat" or "Generate" → "Chat" tab
4. **Expected:** Conversation is automatically created in Firestore
5. **Verify:** Open Firebase Console → Firestore → `chatConversations` collection
6. **Should see:** New document with your user ID, topic, and video IDs

#### Test 1.2: Save User Messages
**Steps:**
1. Type a message in chat: "What is this about?"
2. Send the message
3. **Expected:** Message appears in UI and saves to Firestore
4. **Verify:** Firebase Console → `chatConversations/{id}/messages` subcollection
5. **Should see:** Message document with `role: 'user'` and your content

#### Test 1.3: Save Assistant Messages
**Steps:**
1. Wait for AI response to complete
2. **Expected:** AI response appears with streaming animation
3. **Verify:** Firebase Console → Same messages subcollection
4. **Should see:** New message with `role: 'assistant'` and AI content

#### Test 1.4: Persist Across Page Refresh
**Steps:**
1. After chatting (2-3 messages), refresh the page (Cmd+R / Ctrl+R)
2. Navigate back to the same videos and topic
3. **Expected:** Previous messages should load automatically
4. **Should see:** Your conversation history restored in the UI

#### Test 1.5: Multiple Conversations
**Steps:**
1. Start a conversation about "React Hooks"
2. Go back to dashboard, search for "Python tutorials"
3. Select different videos and start new chat
4. **Expected:** New conversation created (not overwriting old one)
5. **Verify:** Firebase Console should show 2 separate conversations

---

### 2. Search History Testing

#### Test 2.1: Track Search Queries
**Steps:**
1. Go to dashboard (main search page)
2. Search for "React tutorials"
3. Wait for results to load
4. **Expected:** Search saved to Firestore automatically
5. **Verify:** Firebase Console → `searchHistory` collection
6. **Should see:** Document with query "React tutorials" and result count

#### Test 2.2: Track Multiple Searches
**Steps:**
1. Perform 3-4 different searches:
   - "Python Django"
   - "JavaScript promises"
   - "CSS Grid"
2. **Expected:** Each search is saved
3. **Verify:** Firebase Console should show 3-4 documents in `searchHistory`

#### Test 2.3: Recent Searches in Suggestions
**Steps:**
1. After performing several searches (from Test 2.2)
2. Click on the search input field (don't type anything)
3. **Expected:** See "Recent Searches" section with clock icons
4. **Should see:** Your previous 5 searches listed

#### Test 2.4: Click Recent Search
**Steps:**
1. Open suggestions (click search input)
2. Click on one of your recent searches
3. **Expected:** Search executes automatically with that query
4. **Should see:** New search results for that query

#### Test 2.5: Recent Searches + Trending
**Steps:**
1. Open suggestions and wait (or type 1-2 characters)
2. **Expected:** See both "Recent Searches" and "Trending" sections
3. **Recent** should have clock icons
4. **Trending** should have trending-up icons

---

### 3. Security & Authentication Testing

#### Test 3.1: User-Specific Data
**Steps:**
1. Log in as User A
2. Perform searches and chat
3. Log out and log in as User B (different account)
4. **Expected:** User B should NOT see User A's data
5. **Should see:** Empty search history and no conversations from User A

#### Test 3.2: Anonymous User Handling
**Steps:**
1. Log out (if possible)
2. Try to use chat or search features
3. **Expected:** Graceful handling (no crashes)
4. **Should see:** Either redirect to login or disabled features

---

### 4. Performance Testing

#### Test 4.1: Fast Message Saving
**Steps:**
1. Send 5-10 messages rapidly in chat
2. **Expected:** No UI lag or delays
3. **Verify:** All messages saved to Firestore
4. **Should see:** Smooth experience with instant feedback

#### Test 4.2: Search History Load Speed
**Steps:**
1. Perform 10+ searches to build history
2. Refresh the page and open search suggestions
3. **Expected:** Recent searches load instantly (< 1 second)
4. **Should see:** Quick display of recent searches

---

## 🐛 Common Issues & Solutions

### Issue 1: Messages Not Saving
**Symptoms:** Chat works but messages don't appear in Firestore

**Solutions:**
1. Check console for errors: `console.error('Error saving...')`
2. Verify Firestore rules are deployed: `firebase deploy --only firestore:rules`
3. Confirm user is authenticated: Check Firebase Auth console
4. Check browser console for permission errors

### Issue 2: Recent Searches Not Appearing
**Symptoms:** Search history saves but doesn't show in suggestions

**Solutions:**
1. Verify `useSearchHistory` hook is called in dashboard
2. Check if `uniqueQueries` is populated: Add `console.log(uniqueQueries)`
3. Ensure you've performed at least 1 search with results
4. Try clicking search input to trigger suggestions visibility

### Issue 3: Conversation Not Created
**Symptoms:** Chat UI loads but no Firestore conversation

**Solutions:**
1. Check `selectedVideos.length > 0` - must have videos selected
2. Verify `topic` is set - can't create conversation without topic
3. Look for errors in browser console
4. Check Firestore rules allow write access

### Issue 4: Old Messages Not Loading
**Symptoms:** New session doesn't restore previous messages

**Solutions:**
1. Ensure you're using same videos + topic combination
2. Check if conversation ID is being set correctly
3. Verify messages subcollection exists in Firestore
4. Look for `loadMessages` errors in console

---

## 📊 Verification Checklist

After testing, verify these in Firebase Console:

### Firestore Collections
- [ ] `searchHistory` - Contains your search queries
- [ ] `chatConversations` - Contains conversation metadata
- [ ] `chatConversations/{id}/messages` - Contains chat messages
- [ ] `generatedContent` - Ready for future content saves

### Data Structure
- [ ] Each search has `userId`, `query`, `timestamp`, `resultCount`
- [ ] Each conversation has `userId`, `topic`, `videoIds`, `messageCount`
- [ ] Each message has `conversationId`, `role`, `content`, `timestamp`

### Security
- [ ] You can only read/write YOUR data
- [ ] Cannot access other users' searches/chats
- [ ] Anonymous users cannot write data

---

## 🎯 Expected User Experience

### For Chat
1. **Seamless:** Messages save automatically, no "Save" button needed
2. **Fast:** No noticeable delay when sending messages
3. **Persistent:** Conversations survive page refreshes
4. **Private:** Your chats are yours alone

### For Search
1. **Automatic:** Searches tracked without user action
2. **Helpful:** Recent searches provide quick access to past topics
3. **Clean:** Only unique queries shown (no duplicates)
4. **Recent First:** Most recent searches appear at top

---

## 🚀 Next Steps After Testing

If all tests pass:
1. ✅ Mark features as production-ready
2. 📝 Document any edge cases found
3. 🎨 Consider UI enhancements:
   - Chat history sidebar to switch conversations
   - Search history management (clear all, delete individual)
   - Content archive UI for generated content

If tests fail:
1. 🐛 Note specific failure scenario
2. 📋 Check "Common Issues" section above
3. 🔍 Review implementation in:
   - `/components/create/ChatTab.tsx`
   - `/app/dashboard/page.tsx`
   - `/components/SearchSuggestions.tsx`
   - `/hooks/useChatHistory.ts`
   - `/hooks/useSearchHistory.ts`

---

## 💡 Manual Testing Tips

### Browser DevTools
1. **Console:** Watch for errors/warnings
2. **Network:** Monitor Firestore API calls
3. **Application → Storage:** Check auth tokens

### Firebase Console
1. **Firestore:** Real-time data updates
2. **Auth:** Verify user sessions
3. **Usage:** Monitor read/write counts

### Quick Debug Commands
```javascript
// In browser console, check hook state:
// (Only works if using React DevTools)

// See current conversation:
// Navigate to ChatTab component in React DevTools

// See search history:
// Navigate to SearchSuggestions component in React DevTools
```

---

## 📞 Support

If you encounter issues:
1. Check browser console for errors
2. Review Firestore security rules
3. Verify Firebase config in `.env.local`
4. Ensure all dependencies are installed: `npm install`

**Build Status:** ✅ All integrations compile successfully  
**Ready to Test:** ✅ YES  
**Estimated Test Time:** 15-20 minutes for full suite
