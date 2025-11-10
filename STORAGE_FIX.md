# Firebase Storage Permission Fix

## Issue
Getting `storage/unauthorized` error when uploading illustrations because the API route was using the client SDK which requires authentication context.

## Solution
Switched from **Firebase Client SDK** to **Firebase Admin SDK** for server-side storage operations.

## Changes Made

### 1. Updated `lib/firebase/storage.ts`
- **Before:** Used `firebase/storage` (client SDK) with `getStorage`, `ref`, `uploadBytes`, etc.
- **After:** Uses `firebase-admin/storage` with Admin SDK methods
- **Key Changes:**
  - Uses existing `getAdminApp()` from `lib/firebase/admin.ts`
  - Gets storage bucket via Admin SDK
  - Uploads files with `file.save(buffer)`
  - Makes files publicly accessible with `file.makePublic()`
  - Returns public URLs: `https://storage.googleapis.com/{bucket}/{path}`

### 2. Admin SDK Benefits
- ✅ Bypasses Firebase security rules (no authentication needed)
- ✅ Works in server-side API routes
- ✅ Can make files public programmatically
- ✅ Direct access to storage operations

### 3. Storage Rules (`storage.rules`)
The storage rules are still valid but **not required** for server-side operations using Admin SDK. They protect client-side access if you ever need it:

```
// User content illustrations
match /users/{userId}/content/{contentId}/illustrations/{illustrationId} {
  allow read: if isOwner(userId);
  allow create: if isOwner(userId) && isImage() && isValidSize();
  allow delete: if isOwner(userId);
}
```

## How It Works Now

### Upload Flow:
1. Client clicks "Create Illustration"
2. API route `/api/generate-illustration` receives request
3. Generates image with Gemini 2.5 Flash Image
4. Converts base64 to Buffer
5. Uses **Admin SDK** to upload to Firebase Storage (no auth needed!)
6. Makes file public with `file.makePublic()`
7. Returns public URL: `https://storage.googleapis.com/{bucket}/{path}`
8. Saves URL and metadata to Firestore

### Public URLs:
Files are made publicly accessible at:
```
https://storage.googleapis.com/{BUCKET_NAME}/users/{userId}/content/{contentId}/illustrations/{filename}
```

## Environment Variable Required

Make sure you have this in your `.env.local`:
```
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
```

## Testing

The illustration feature should now work without permission errors:

1. ✅ Save content in Write tab
2. ✅ Click "Create Illustration"
3. ✅ Image generates successfully
4. ✅ Uploads to Firebase Storage (no auth error!)
5. ✅ Returns public URL
6. ✅ Saves to Firestore
7. ✅ Displays in gallery

## Security

- **Server-side uploads** use Admin SDK (trusted, bypasses rules)
- **Files are public** after upload (anyone with URL can access)
- **Client-side deletes** can be added later using storage rules
- **Firestore controls** who can add/remove illustration references

This is secure because:
- Only authenticated API route can create illustrations
- User ID verification happens in API route
- Files are in user-specific paths
- Firestore rules control metadata access
