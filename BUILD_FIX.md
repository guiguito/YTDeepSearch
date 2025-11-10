# Build Error Fix - Module 'net' Not Found

## Issue
Build was failing with `Module not found: Can't resolve 'net'` because `firebase-admin` (server-side) was being imported in a client component (`IllustrationGallery.tsx`).

## Root Cause
```
Client Component (IllustrationGallery.tsx)
  ↓ imported
lib/firebase/storage.ts
  ↓ imported
firebase-admin/storage
  ↓ requires Node.js modules
'net', 'http', 'https' (not available in browser!)
```

Firebase Admin SDK is **server-side only** and cannot be bundled for the browser.

## Solution
Separated server-side and client-side operations:

### 1. Created API Route for Deletion
**File:** `app/api/delete-illustration/route.ts`
- Handles deletion server-side
- Uses Firebase Admin SDK safely
- Returns success/error response

### 2. Updated Client Component
**File:** `components/content/IllustrationGallery.tsx`
- Removed direct imports of `firebase-admin` code
- Calls API route instead: `POST /api/delete-illustration`
- No longer tries to use server-side modules

## Architecture

### Before (❌ Broken):
```
Browser → IllustrationGallery.tsx → firebase-admin → Node.js modules (ERROR!)
```

### After (✅ Fixed):
```
Browser → IllustrationGallery.tsx → API Route → firebase-admin → Node.js modules
```

## Files Changed

1. **Created:** `app/api/delete-illustration/route.ts`
   - Server-side API endpoint
   - Handles storage deletion
   - Updates Firestore
   - Manages default illustration logic

2. **Updated:** `components/content/IllustrationGallery.tsx`
   - Removed: `import { deleteIllustration } from '@/lib/firebase/storage'`
   - Removed: Firebase Admin imports
   - Added: API route fetch call

3. **No Changes Needed:** `lib/firebase/storage.ts`
   - Still uses Firebase Admin SDK
   - Only imported by API routes (server-side)

## Summary

**Problem:** Client component importing server-only code
**Solution:** Use API routes as the bridge between client and server
**Result:** Clean separation, build succeeds ✅

## Pattern for Future

When working with Firebase Admin SDK:
- ✅ **DO** use in API routes (`app/api/**/route.ts`)
- ✅ **DO** use in Server Components
- ❌ **DON'T** import in Client Components (`'use client'`)
- ❌ **DON'T** import in hooks or client utilities

If you need Admin SDK functionality from client:
1. Create an API route
2. Call it from the client with `fetch()`
3. Return JSON response
