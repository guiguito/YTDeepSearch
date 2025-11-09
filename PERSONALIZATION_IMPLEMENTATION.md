# Personalization Feature Implementation

## Overview
Added a personalization layer that allows users to define their identity and writing style preferences, which are then used to tailor AI-generated content.

## Changes Made

### 1. Type Definitions (`types/index.ts`)
- Added `identity` and `writingStyle` optional fields to `UserPreferences` interface
- Added corresponding fields to `UpdateUserPreferencesData` interface
- Added `personalization` optional field to `ChatRequest` interface
- Added `personalization` optional field to `ContentGenerationRequest` interface

### 2. Preferences Modal (`components/PreferencesModal.tsx`)
**NEW FILE** - Created a modal component with:
- "Who am I?" - Single-line input (max 200 characters)
- "My writing style" - Multi-line textarea (max 1000 characters)
- Save/Cancel buttons with loading states
- Auto-loads current preferences when opened
- Saves to Firestore using `useUserPreferences` hook

### 3. User Menu Integration (`components/auth/UserMenuWithNav.tsx`)
- Added "Preferences" menu item with Settings icon
- Positioned between "Content Created" and "Sign out"
- Opens the PreferencesModal when clicked
- Closes dropdown menu when preferences is clicked

### 4. Content Generation Integration (`lib/ai/content-generation.ts`)
- Modified `generateContent` function to accept personalization data
- Builds personalization context when identity or writing style is provided
- Injects context into the AI prompt with:
  - "About the Author: {identity}"
  - "Preferred Writing Style: {writingStyle}"
  - Instruction to adapt content to match the context and style

### 5. Chat Integration (`lib/ai/chat.ts`)
- Modified `chatWithVideos` function to accept personalization data
- Builds personalization context when identity or writing style is provided
- Injects context into the AI prompt with:
  - "About the User: {identity}"
  - "Preferred Communication Style: {writingStyle}"
  - Instruction to adapt responses to match the context and style

### 6. Component Updates
Updated the following components to pass personalization data to API calls:

#### `components/create/GenerateTab.tsx`
- Added `useUserPreferences` hook
- Passes personalization data to `/api/generate/stream` endpoint

#### `components/create/ChatTab.tsx`
- Added `useUserPreferences` hook
- Passes personalization data to `/api/chat/stream` endpoint

#### `components/workspace/WriteTab.tsx`
- Added `useUserPreferences` hook
- Passes personalization data to `/api/generate/stream` endpoint

### 7. Firestore Security Rules
- Verified that `firestore.rules` already includes proper read/write permissions for the `preferences` subcollection
- Rules ensure users can only access their own preferences data

## User Flow

1. **Access Preferences**
   - User clicks on their profile in the header
   - User menu dropdown appears
   - User clicks "Preferences" menu item

2. **Edit Preferences**
   - Preferences modal opens
   - User enters/edits "Who am I?" description
   - User enters/edits "My writing style" preferences
   - User clicks "Save"
   - Preferences are saved to Firestore
   - Modal closes after brief success indicator

3. **Content Generation**
   - When user generates content or chats, the system automatically:
     - Retrieves their preferences
     - Includes personalization data in API request
     - AI uses this context to tailor the response

## Data Storage

Preferences are stored in Firestore at:
```
/users/{userId}/preferences/settings
```

Fields:
- `identity` (string, optional) - User's self-description
- `writingStyle` (string, optional) - User's preferred writing style
- `updatedAt` (timestamp) - Last update time

## Technical Details

### Personalization Context Format (Content Generation)
```
Personalization Context:
About the Author: {user's identity}
Preferred Writing Style: {user's writing style}
Please adapt the content to match this context and style.
```

### Personalization Context Format (Chat)
```
Personalization Context:
About the User: {user's identity}
Preferred Communication Style: {user's writing style}
Please adapt your responses to match this context and style.
```

### Optional Injection
- Personalization context is only added to prompts when at least one field is populated
- Empty or undefined preferences result in no personalization context

## Benefits

1. **Consistent Voice** - Content matches user's personal or professional style
2. **Better Context** - AI understands user's background and adapts accordingly
3. **Persistent** - Settings saved across sessions
4. **Flexible** - Users can update preferences anytime
5. **Optional** - Works without preferences for users who don't set them

## Future Enhancements

Potential improvements:
- Add more granular style options (formality level, use of emojis, etc.)
- Allow different personas for different types of content
- Template/preset styles (e.g., "Academic", "Casual Blogger", "Corporate")
- Preview mode to test style before saving
- Export/import preferences
