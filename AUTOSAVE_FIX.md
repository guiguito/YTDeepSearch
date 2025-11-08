# Auto-Save Fix

## Problem Identified

The auto-save feature was checking for `selectedVideos.length === 1`, but:
- The AI smart selection automatically selects **3 videos** at once
- Users were seeing logs like:
  ```
  Auto-save check: {videosLength: 3, currentProjectId: null, topic: 'vibe marketing', isLoggedIn: true}
  Auto-save check: {videosLength: 4, currentProjectId: null, topic: 'vibe marketing', isLoggedIn: true}
  ```
- But no project was being created because the condition required exactly 1 video

## Solution Applied

### 1. Changed the video count check
**Before:**
```typescript
if (selectedVideos.length === 1 && !currentProjectId && topic && user)
```

**After:**
```typescript
if (selectedVideos.length > 0 && !currentProjectId && topic && user && !isCreatingProjectRef.current)
```

### 2. Added protection against duplicate creation
- Added `isCreatingProjectRef` to track if project creation is in progress
- This prevents multiple creation attempts as videos are being added one by one
- The ref is reset on:
  - Successful creation
  - Failed creation (to allow retry)
  - New search (to allow new project)

### 3. Fixed the trigger point
Now auto-save triggers when:
- ✅ At least 1 video is selected
- ✅ No current project exists
- ✅ Topic is set
- ✅ User is logged in
- ✅ Not already creating a project

## Files Changed

1. `app/dashboard/page.tsx`
   - Line 67: Added `isCreatingProjectRef`
   - Line 131: Reset ref on new search
   - Line 159-217: Updated auto-save logic

## Testing

Now when you:
1. Search from landing page
2. Wait for AI to auto-select 3 videos (or manually select any number)

You should see:
```
Auto-save check: {videosLength: 3, currentProjectId: null, topic: '...', isLoggedIn: true}
Creating auto-save project...
Project created successfully: <projectId>
```

And a toast notification: **"Project created automatically"**

## Expected Behavior

- ✅ Works with AI smart selection (3 videos)
- ✅ Works with manual single video selection
- ✅ Works with any number of selected videos
- ✅ Only creates project once (protected by ref)
- ✅ Allows new project on new search
- ✅ Requires user to be logged in
