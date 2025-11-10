# Firebase Admin Credentials Setup

## Error: "Could not load the default credentials"

This error occurs because Firebase Admin SDK needs authentication to access Firebase services in local development.

## Solutions

### Option 1: Use Firebase Emulators (Recommended for Local Dev)

Run the Firebase Storage emulator locally to avoid needing credentials:

#### 1. Install Firebase Emulator Suite
```bash
npm install -g firebase-tools
```

#### 2. Start the Emulators
```bash
firebase emulators:start
```

This starts:
- Firestore emulator on port 8080
- Storage emulator on port 9199
- Auth emulator on port 9099

#### 3. Your app will automatically connect to emulators
The code already checks for `FIRESTORE_EMULATOR_HOST` and connects to emulators when available.

### Option 2: Use Service Account (For Production-like Testing)

#### 1. Download Service Account Key

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Select your project
3. Go to **Project Settings** > **Service Accounts**
4. Click **Generate New Private Key**
5. Download the JSON file

#### 2. Add to Environment Variables

**Option A: Use GOOGLE_APPLICATION_CREDENTIALS (Recommended)**
```bash
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/serviceAccountKey.json"
```

Add to `.env.local`:
```
GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccountKey.json
```

**Option B: Inline Service Account Key**
Add the entire JSON content as a single-line string in `.env.local`:
```
FIREBASE_SERVICE_ACCOUNT_KEY='{"type":"service_account","project_id":"...","private_key_id":"...","private_key":"...","client_email":"...","client_id":"...","auth_uri":"...","token_uri":"...","auth_provider_x509_cert_url":"...","client_x509_cert_url":"..."}'
```

⚠️ **Security Note:** Never commit service account keys to git! Add to `.gitignore`.

### Option 3: Use gcloud CLI Authentication

If you have Google Cloud SDK installed:

```bash
gcloud auth application-default login
```

This sets up default credentials for local development.

## Verify Setup

After setting up credentials, restart your dev server:
```bash
npm run dev
```

The illustration feature should now work without authentication errors!

## For Production (Firebase App Hosting)

When deployed to Firebase App Hosting, credentials are automatically configured. No setup needed!

## Current Project Configuration

Make sure these environment variables are set in `.env.local`:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=your-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
NEXT_PUBLIC_FIREBASE_APP_ID=your-app-id
GOOGLE_AI_API_KEY=your-gemini-api-key
```

## Quick Test

Try creating an illustration:
1. Save content in Write tab
2. Click "Create Illustration"
3. Should generate without credential errors ✅
