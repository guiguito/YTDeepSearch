# Environment Setup for Service Account

You've added `serviceKey.json` to your project. Now configure the environment variable to use it.

## Step 1: Add to .env.local

Create or edit `.env.local` in the project root and add:

```env
GOOGLE_APPLICATION_CREDENTIALS=./serviceKey.json
```

Or use the absolute path:
```env
GOOGLE_APPLICATION_CREDENTIALS=/Users/guiguito/Documents/GitHub/YoutubeDeepSearchWarpSonnet45/serviceKey.json
```

## Step 2: Restart Dev Server

```bash
npm run dev
```

## Step 3: Test Illustration Upload

1. Save content in Write tab
2. Click "Create Illustration"
3. Should now work without credential errors! ✅

## Security Note

✅ `serviceKey.json` is now in `.gitignore` - it won't be committed to git
⚠️ Never share this file or commit it to version control

## Alternative: Environment Variable

Instead of a file path, you can also set the credentials directly:

```bash
export GOOGLE_APPLICATION_CREDENTIALS="/Users/guiguito/Documents/GitHub/YoutubeDeepSearchWarpSonnet45/serviceKey.json"
```

Then restart your terminal and dev server.
