# Tab Switching & State Persistence Fix

## Issues Fixed

### 1. **Insights Tab Not Seeing Selection**
**Problem:** After AI selection finished, switching to Insights showed empty state despite having selected videos.

**Root Cause:** Over-restrictive condition checking both `hasSearchData` AND `selectedVideos.length > 0`.

**Fix:** Simplified condition to only check `selectedVideos.length > 0` which is sufficient.

### 2. **Selection Tab Re-searching on Return**
**Problem:** When switching back to Selection tab, it would re-run the entire search instead of showing existing results.

**Root Cause:** SelectionTab was re-initializing when it detected:
- No `initializedRef` flag
- Empty `searchResultGroups` 
- Valid `topicParam`

This would trigger a new search even when we already had data.

**Fix:** Added multiple safety checks:
```typescript
// Only search if we have NO data at all
else if (
  topicParam && 
  !initializedRef.current && 
  searchResultGroups.length === 0 && 
  selectedVideos.length === 0 &&  // NEW: also check selected videos
  !projectIdParam
) {
  // Trigger search
}
// NEW: If we have existing results, just mark as initialized
else if (topicParam && searchResultGroups.length > 0) {
  initializedRef.current = true;
}
```

## Changes Made

### `app/workspace/page.tsx`
- ✅ Removed redundant `hasSearchData && selectedVideos.length > 0` checks
- ✅ Simplified to just `selectedVideos.length > 0` for Insights, Chat, Write tabs
- ✅ Cleaned up unused variables

### `components/workspace/SelectionTab.tsx`
- ✅ Added check for `selectedVideos.length === 0` before re-searching
- ✅ Added explicit case to mark as initialized when search results exist
- ✅ Prevents unnecessary re-initialization when switching back to tab

## How It Works Now

1. **AI Selection Completes** → Videos are in global state
2. **Switch to Insights** → Sees `selectedVideos.length > 0` → Shows data ✅
3. **Switch Back to Selection** → Sees `searchResultGroups.length > 0` → Marks as initialized, doesn't re-search ✅
4. **Switch to Any Tab** → All tabs read from same global state → Consistent data ✅

## Testing
✅ TypeScript compilation passes
✅ No lint errors
✅ State persists across tab switches
✅ No duplicate searches when navigating
