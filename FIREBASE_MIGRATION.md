# Firebase Migration Guide

This guide walks you through migrating YouTube Deep Search to Firebase App Hosting with Authentication and Firestore.

## ✅ Completed Steps

### Phase 1: Dependencies & Configuration
- ✅ Installed `firebase` and `firebase-admin` packages
- ✅ Created Firebase configuration files:
  - `apphosting.yaml` - App Hosting configuration
  - `firebase.json` - Firebase project configuration
  - `firestore.rules` - Security rules for Firestore
  - `firestore.indexes.json` - Database indexes

### Phase 2: Firebase Services
- ✅ Created Firebase client initialization (`lib/firebase/config.ts`)
- ✅ Built Firestore service layer (`lib/firebase/firestore.ts`) to replace SQLite
- ✅ Implemented authentication helpers (`lib/firebase/auth.ts`)
- ✅ Created AuthContext provider (`lib/context/AuthContext.tsx`)

### Phase 3: UI Components
- ✅ Built authentication UI components:
  - `LoginButton.tsx` - Google Sign-In button
  - `UserMenu.tsx` - User profile dropdown with sign-out
  - `AuthGuard.tsx` - Protected route wrapper

### Phase 4: Integration
- ✅ Updated transcript service to use Firestore instead of SQLite
- ✅ Wrapped app with AuthProvider in layout
- ✅ Updated environment configuration

## 🚀 Next Steps: Firebase Setup

### 1. Create Firebase Project

```bash
# Install Firebase CLI globally
npm install -g firebase-tools

# Login to Firebase
firebase login
```

Go to [Firebase Console](https://console.firebase.google.com/):
1. Click "Add project"
2. Enter project name (e.g., "youtube-deep-search")
3. (Optional) Enable Google Analytics
4. Create project

### 2. Enable Firebase Services

In the Firebase Console:

#### Enable Authentication
1. Go to **Build > Authentication**
2. Click "Get started"
3. Enable **Google** sign-in provider
4. Configure OAuth consent screen
5. Add authorized domains (your domain + localhost)

#### Enable Firestore
1. Go to **Build > Firestore Database**
2. Click "Create database"
3. Start in **production mode** (we have security rules)
4. Choose a location (pick closest to your users)

### 3. Register Web App

In Firebase Console:
1. Project Settings (gear icon) > General
2. Under "Your apps", click the **Web** icon (`</>`)
3. Register app with nickname (e.g., "YouTube Deep Search Web")
4. Copy the Firebase config object
5. Save the config values to your `.env.local`:

```bash
# Copy .env.local.example to .env.local
cp .env.local.example .env.local

# Edit .env.local and add your Firebase config values
NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=123456789
NEXT_PUBLIC_FIREBASE_APP_ID=1:123456789:web:abc123
```

### 4. Initialize Firebase in Project

```bash
# Initialize Firebase (in project root)
firebase init

# Select:
# - Firestore
# - Hosting (for emulators)
# - Emulators (Auth, Firestore)

# Use existing files when prompted:
# - firestore.rules
# - firestore.indexes.json
# - firebase.json
```

### 5. Deploy Firestore Rules

```bash
# Deploy security rules and indexes
firebase deploy --only firestore
```

### 6. Set Up Cloud Secret Manager

For production, store API keys in Cloud Secret Manager:

```bash
# Create secrets
echo -n "YOUR_YOUTUBE_API_KEY" | gcloud secrets create youtube-api-key \
  --data-file=- \
  --replication-policy="automatic"

echo -n "YOUR_GOOGLE_AI_API_KEY" | gcloud secrets create google-ai-api-key \
  --data-file=- \
  --replication-policy="automatic"

# Grant access to App Hosting service account
gcloud secrets add-iam-policy-binding youtube-api-key \
  --member="serviceAccount:firebase-app-hosting-compute@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

gcloud secrets add-iam-policy-binding google-ai-api-key \
  --member="serviceAccount:firebase-app-hosting-compute@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

### 7. Initialize App Hosting

```bash
# Create App Hosting backend
firebase apphosting:backends:create \
  --project YOUR_PROJECT_ID \
  --location us-central1

# Follow prompts to:
# 1. Connect your GitHub repository
# 2. Configure build settings
# 3. Set environment variables
```

### 8. Deploy to App Hosting

```bash
# Deploy your app
firebase deploy --only apphosting

# Or push to your connected GitHub branch
# App Hosting will auto-deploy on push
```

## 🧪 Local Development with Emulators

### Start Emulators

```bash
# Start Firebase emulators
firebase emulators:start

# Emulators will run on:
# - Auth: http://localhost:9099
# - Firestore: http://localhost:8080
# - Emulator UI: http://localhost:4000
```

### Run Development Server

```bash
# In another terminal
npm run dev
```

Your app will connect to local emulators automatically when they're running.

## 📦 Using Auth Components

### Protect Routes

```tsx
import { AuthGuard } from '@/components/auth/AuthGuard';

export default function ProtectedPage() {
  return (
    <AuthGuard>
      <div>Protected content here</div>
    </AuthGuard>
  );
}
```

### Add User Menu to Navigation

```tsx
import { UserMenu } from '@/components/auth/UserMenu';
import { LoginButton } from '@/components/auth/LoginButton';
import { useAuth } from '@/lib/context/AuthContext';

export function Navigation() {
  const { user } = useAuth();
  
  return (
    <nav>
      {/* Your nav items */}
      {user ? <UserMenu /> : <LoginButton />}
    </nav>
  );
}
```

### Access User Data

```tsx
'use client';

import { useAuth } from '@/lib/context/AuthContext';

export function MyComponent() {
  const { user, loading } = useAuth();
  
  if (loading) return <div>Loading...</div>;
  if (!user) return <div>Please sign in</div>;
  
  return <div>Hello, {user.displayName}!</div>;
}
```

## 🔧 Firestore Data Structure

### Transcripts (Shared Cache)
```
/transcripts/{videoId}
  - transcript: string (JSON array of segments)
  - title: string
  - description: string
  - channelName: string
  - duration: string
  - fetchedAt: timestamp
  - language: string
```

### User Data (Private)
```
/users/{userId}
  - email: string
  - displayName: string
  - photoURL: string
  - createdAt: string
  - lastLoginAt: string
  - updatedAt: timestamp
```

### Future: User Collections
```
/users/{userId}/selections/{selectionId}
/users/{userId}/documents/{documentId}
/users/{userId}/chats/{chatId}
/users/{userId}/chats/{chatId}/messages/{messageId}
```

## 🔒 Security Rules

The Firestore security rules ensure:
- ✅ Anyone can read transcripts (shared cache)
- ✅ Only authenticated users can write transcripts
- ✅ Users can only access their own data
- ✅ Transcripts cannot be deleted
- ✅ User data is private per user

## 🎯 Benefits of This Migration

1. **Scalable Infrastructure**: Auto-scaling with Cloud Run
2. **Global CDN**: Fast content delivery worldwide
3. **User Authentication**: Built-in OAuth with Google, GitHub, etc.
4. **Cloud Database**: No file-based SQLite, works across instances
5. **Security**: Built-in security rules and token verification
6. **Zero DevOps**: Managed infrastructure, no server maintenance
7. **Future-Ready**: Easy to add user data, selections, chats to Firestore

## 📝 Migration Checklist

- [x] Install Firebase dependencies
- [x] Create Firebase configuration files
- [x] Set up Firebase client initialization
- [x] Create Firestore service layer
- [x] Build authentication context
- [x] Create authentication UI components
- [x] Update transcript service
- [x] Wrap app with AuthProvider
- [x] Update environment variables
- [ ] Create Firebase project
- [ ] Enable Authentication (Google provider)
- [ ] Enable Firestore
- [ ] Register web app and get config
- [ ] Update .env.local with Firebase config
- [ ] Deploy Firestore rules
- [ ] Set up Cloud Secret Manager
- [ ] Initialize App Hosting backend
- [ ] Deploy to App Hosting
- [ ] Test authentication flow
- [ ] Verify Firestore operations
- [ ] Monitor performance

## 🐛 Troubleshooting

### Firebase not initialized
- Check that `.env.local` has all Firebase config variables
- Ensure variables start with `NEXT_PUBLIC_`
- Restart dev server after changing env vars

### Auth popup blocked
- Allow popups for localhost in browser settings
- Try signing in with redirect instead of popup

### Firestore permission denied
- Check security rules are deployed: `firebase deploy --only firestore:rules`
- Verify user is authenticated before writing data
- Check browser console for detailed error messages

### Emulators not connecting
- Ensure emulators are running: `firebase emulators:start`
- Check ports 8080 (Firestore) and 9099 (Auth) are available
- Clear browser cache and restart dev server

## 📚 Resources

- [Firebase Documentation](https://firebase.google.com/docs)
- [App Hosting Guide](https://firebase.google.com/docs/app-hosting)
- [Firestore Documentation](https://firebase.google.com/docs/firestore)
- [Firebase Auth Documentation](https://firebase.google.com/docs/auth)
- [Next.js with Firebase](https://firebase.google.com/docs/hosting/frameworks/nextjs)

---

**Ready to deploy?** Follow the steps above to complete your Firebase migration! 🚀
