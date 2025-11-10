# Firebase Admin SDK Migration for API Routes

## Issue Fixed
API routes were using the **client Firestore SDK** which requires user authentication and doesn't work server-side with service account credentials. This caused `PERMISSION_DENIED` errors.

## Solution
Migrated API routes to use **Firebase Admin SDK** for both Storage and Firestore operations.

## Files Updated

### 1. `/app/api/generate-illustration/route.ts`
**Before:**
```typescript
import { getFirebaseFirestore } from '@/lib/firebase/config';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';

const firestore = getFirebaseFirestore();
const contentRef = doc(firestore, 'users', userId, 'generatedContent', contentId);
await updateDoc(contentRef, updateData);
```

**After:**
```typescript
import { getAdminFirestore } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';

const firestore = getAdminFirestore();
const contentRef = firestore.collection('users').doc(userId).collection('generatedContent').doc(contentId);
await contentRef.update(updateData);
```

### 2. `/app/api/delete-illustration/route.ts`
**Before:**
```typescript
import { getFirebaseFirestore } from '@/lib/firebase/config';
import { doc, updateDoc, arrayRemove, getDoc } from 'firebase/firestore';

const firestore = getFirebaseFirestore();
const contentRef = doc(firestore, 'users', userId, 'generatedContent', contentId);
const contentDoc = await getDoc(contentRef);
await updateDoc(contentRef, updateData);
```

**After:**
```typescript
import { getAdminFirestore } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';

const firestore = getAdminFirestore();
const contentRef = firestore.collection('users').doc(userId).collection('generatedContent').doc(contentId);
const contentDoc = await contentRef.get();
await contentRef.update(updateData);
```

## Key Differences

### Client SDK vs Admin SDK

| Feature | Client SDK | Admin SDK |
|---------|-----------|-----------|
| **Authentication** | User credentials (Firebase Auth) | Service account key |
| **Permissions** | Firestore security rules | Bypasses rules (full access) |
| **Where to use** | Client components, browser | API routes, server-side |
| **Import from** | `firebase/firestore` | `firebase-admin/firestore` |
| **Document ref** | `doc(firestore, 'path')` | `firestore.collection().doc()` |
| **Update** | `updateDoc(ref, data)` | `ref.update(data)` |
| **Get** | `getDoc(ref)` | `ref.get()` |
| **Array ops** | `arrayUnion()`, `arrayRemove()` | `FieldValue.arrayUnion()`, `FieldValue.arrayRemove()` |

## Benefits

✅ **Consistent credentials** - Storage and Firestore both use service account
✅ **No permission errors** - Admin SDK bypasses security rules
✅ **Server-side validation** - Can enforce business logic before writes
✅ **Better security** - Sensitive operations happen server-side
✅ **Easier to maintain** - All server operations use same SDK

## Current Architecture

### Client-Side (Browser)
- Uses **Client SDK** (`firebase/firestore`)
- Authenticated with user credentials
- Subject to Firestore security rules
- Used in: `useGeneratedContent` hook, client components

### Server-Side (API Routes)
- Uses **Admin SDK** (`firebase-admin`)
- Authenticated with service account key
- Bypasses security rules (full access)
- Used in: `/api/generate-illustration`, `/api/delete-illustration`

## Testing

After these changes, illustration upload should work:

1. ✅ Service account credentials loaded
2. ✅ Storage upload uses Admin SDK
3. ✅ Firestore write uses Admin SDK
4. ✅ No permission errors

Try creating an illustration now - it should succeed! 🎉

## Future Considerations

Consider migrating more operations to server-side API routes:
- Content creation/update/delete
- Chat message persistence
- Search history
- Project management

This would centralize business logic and make the app more maintainable.
