# Firebase Migration - Quick Start

## 🎉 What's Been Done

Your app is now **Firebase-ready**! All code changes are complete:

### ✅ Infrastructure
- Firebase dependencies installed (`firebase`, `firebase-admin`)
- Configuration files created (App Hosting, Firestore rules, indexes)
- Firestore replaces SQLite for transcript caching
- Authentication system fully integrated

### ✅ New Features
- **Google Sign-In** - One-click authentication
- **User profiles** - Stored in Firestore
- **Protected routes** - Use `<AuthGuard>` component
- **User menu** - Profile dropdown with sign-out

### ✅ Files Created
```
apphosting.yaml              # Firebase App Hosting config
firebase.json                # Firebase project config
firestore.rules              # Security rules
firestore.indexes.json       # Database indexes

lib/firebase/
  ├── config.ts              # Firebase initialization
  ├── auth.ts                # Authentication helpers
  └── firestore.ts           # Database operations

lib/context/
  └── AuthContext.tsx        # Auth state management

components/auth/
  ├── LoginButton.tsx        # Google Sign-In button
  ├── UserMenu.tsx           # User profile menu
  ├── AuthGuard.tsx          # Route protection
  └── index.ts               # Barrel export
```

## 🚀 Next Steps (15 minutes)

### 1. Create Firebase Project (3 min)
```bash
# Install CLI and login
npm install -g firebase-tools
firebase login
```

Go to https://console.firebase.google.com/ → "Add project"

### 2. Enable Services (2 min)
In Firebase Console:
- **Authentication** → Enable Google provider
- **Firestore Database** → Create database (production mode)

### 3. Register Web App (2 min)
- Project Settings → Add web app
- Copy Firebase config values
- Paste into `.env.local`:

```bash
cp .env.local.example .env.local
# Edit .env.local with your Firebase config
```

### 4. Deploy Security Rules (1 min)
```bash
firebase init  # Select Firestore, use existing files
firebase deploy --only firestore
```

### 5. Test Locally (5 min)
```bash
# Terminal 1: Start emulators
firebase emulators:start

# Terminal 2: Start dev server
npm run dev
```

Visit http://localhost:3000 and test Google Sign-In!

### 6. Deploy to Production (2 min)
```bash
# Initialize App Hosting
firebase apphosting:backends:create --project YOUR_PROJECT_ID

# Deploy
firebase deploy --only apphosting
```

## 📝 Using Authentication

### Add login to your navbar
```tsx
import { UserMenu, LoginButton, useAuth } from '@/components/auth';

export function Navbar() {
  const { user } = useAuth();
  return (
    <nav>
      {/* Your nav items */}
      {user ? <UserMenu /> : <LoginButton />}
    </nav>
  );
}
```

### Protect a page
```tsx
import { AuthGuard } from '@/components/auth';

export default function MyPage() {
  return (
    <AuthGuard>
      <div>Only authenticated users see this</div>
    </AuthGuard>
  );
}
```

### Access user data
```tsx
import { useAuth } from '@/components/auth';

function Profile() {
  const { user, loading } = useAuth();
  if (loading) return <div>Loading...</div>;
  if (!user) return <div>Not logged in</div>;
  return <div>Hello {user.displayName}!</div>;
}
```

## 🔥 What Changed

### Before (SQLite)
```ts
import { transcriptDb } from '@/lib/db';
const cached = transcriptDb.get(videoId);  // Synchronous
```

### After (Firestore)
```ts
import { transcriptDb } from '@/lib/firebase/firestore';
const cached = await transcriptDb.get(videonow Id);  // Async
```

**Note**: All transcript operations are now async. The API remains the same!

## 🎯 Key Benefits

- ✅ **No server setup** - Firebase handles everything
- ✅ **Auto-scaling** - Handles traffic spikes automatically
- ✅ **Global CDN** - Fast worldwide
- ✅ **Built-in auth** - Google, GitHub, etc.
- ✅ **Real-time capable** - Can add live features later
- ✅ **User data ready** - Easy to add selections, chats, documents

## 📚 Full Documentation

See `FIREBASE_MIGRATION.md` for:
- Detailed setup instructions
- Cloud Secret Manager setup
- Firestore data structures
- Security rules explanation
- Troubleshooting guide
- Advanced configuration

## 🆘 Quick Troubleshooting

**Firebase not found?**
```bash
npm install firebase firebase-admin
```

**Auth not working?**
- Check `.env.local` has all `NEXT_PUBLIC_FIREBASE_*` variables
- Restart dev server: `npm run dev`

**Firestore errors?**
- Deploy rules: `firebase deploy --only firestore:rules`
- Check you're signed in (use `<AuthGuard>`)

**Need help?**
Check `FIREBASE_MIGRATION.md` or Firebase Console logs.

---

**You're ready to deploy! 🚀** Just follow the 6 steps above.
