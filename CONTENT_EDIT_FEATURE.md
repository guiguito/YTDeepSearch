# Content Edit Feature

## Overview
Added Edit button to all content cards in Content Created pages, allowing users to open content directly in the Write tab for editing.

## Changes Made

### 1. Updated ContentCard Component (`components/archive/ContentCard.tsx`)

#### Added Edit Button
- New optional `onEdit` prop
- Edit button appears next to View button
- Uses outline style to differentiate from primary View action

#### Fixed Title Overflow
**Before**: `truncate` (single line with ellipsis)
**After**: `line-clamp-2 break-words` (up to 2 lines with proper word wrapping)

This prevents long titles from being completely hidden and makes cards more readable.

```tsx
// Before
<h3 className="font-semibold text-lg mb-1 truncate">{content.title}</h3>

// After
<h3 className="font-semibold text-lg mb-1 line-clamp-2 break-words">{content.title}</h3>
```

#### Button Layout
```tsx
<div className="flex items-center gap-2">
  <Button onClick={() => onView(content)}>
    <Eye /> View
  </Button>
  
  {onEdit && (
    <Button onClick={() => onEdit(content)} variant="outline">
      <Edit /> Edit
    </Button>
  )}
</div>
```

### 2. Workspace ContentCreatedTab (`components/workspace/ContentCreatedTab.tsx`)

#### Added Edit Handler
```typescript
const handleEdit = (content: GeneratedContent) => {
  // Navigate to Write tab with content ID
  router.push(`/workspace?tab=write&editContentId=${content.id}`);
};
```

#### Updated ContentCard Usage
```tsx
<ContentCard
  content={content}
  onView={handleView}
  onDelete={handleDelete}
  onEdit={handleEdit}  // ← Added
/>
```

### 3. Global Archive Page (`app/archive/page.tsx`)

#### Added Edit Handler
```typescript
const handleEdit = (content: GeneratedContent) => {
  // Navigate to workspace with content ID
  if (content.projectId) {
    router.push(`/workspace?tab=write&editContentId=${content.id}`);
  } else {
    router.push(`/workspace?tab=write&editContentId=${content.id}`);
  }
};
```

### 4. WriteTab Component (`components/workspace/WriteTab.tsx`)

#### Added Content Loading for Editing
```typescript
// Read editContentId from URL params
const searchParams = useSearchParams();
const editContentId = searchParams.get('editContentId');

// Load content when editContentId is present
useEffect(() => {
  const loadContentForEdit = async () => {
    if (editContentId) {
      const content = await getContent(editContentId);
      if (content) {
        // Convert to local format
        const localContent: GeneratedContent = {
          contentTypeId: content.type,
          content: content.content,
          generatedAt: new Date(content.createdAt),
          versions: content.versions || [...],
          currentVersion: content.currentVersion || 1,
        };
        
        setGeneratedContents([localContent]);
        setActiveContentIndex(0);
        setEditedContent(content.content);
        setIsEditMode(true); // Auto-enter edit mode
        
        toast.info('Content loaded for editing');
      }
    }
  };
  
  loadContentForEdit();
}, [editContentId, getContent]);
```

## User Flow

### From Workspace Content Created Tab
1. User views their saved content
2. Clicks **Edit** button on any content card
3. Navigates to Write tab with content loaded
4. Content automatically opens in edit mode
5. User can modify and save changes (creates new version)

### From Global Archive Page
1. User browses all their content in `/archive`
2. Clicks **Edit** button on any content card
3. Redirects to `/workspace?tab=write&editContentId={id}`
4. Content loads in Write tab, ready for editing

## Features

### Edit Mode Auto-Activation
When content is loaded via Edit button:
- Automatically enters edit mode
- Content pre-loaded in editor
- Full version history preserved
- All Write tab features available (save, export, etc.)

### Version History Integration
- Edited content creates new version
- Original content preserved
- All versions accessible via History button
- Can restore any previous version

### Title Display Fix
- **Problem**: Long titles were truncated to single line
- **Solution**: Now displays up to 2 lines with proper word wrapping
- **Result**: Better readability, especially for descriptive titles

## Technical Details

### URL Structure
```
/workspace?tab=write&editContentId=abc123
```

### Query Parameter Handling
- `editContentId`: ID of content to load for editing
- Automatically triggers content loading
- Falls back gracefully if content not found

### State Management
```typescript
// Content loads into existing state structure
setGeneratedContents([localContent]);  // Array with single item
setActiveContentIndex(0);              // Select it
setIsEditMode(true);                   // Enter edit mode
setEditedContent(content.content);     // Load in editor
```

## Benefits

1. **Quick Editing**: One-click access to edit mode
2. **Context Preserved**: Opens in workspace with all tools available
3. **Version Safe**: Creates new versions instead of overwriting
4. **Consistent UX**: Same edit experience everywhere
5. **Better Readability**: Fixed title overflow issue

## Testing Checklist

- [ ] Edit button appears on all content cards
- [ ] Clicking Edit navigates to Write tab
- [ ] Content loads correctly in edit mode
- [ ] Can save edits and create new version
- [ ] Version history preserved after editing
- [ ] Long titles display properly (2 lines)
- [ ] Works from both workspace and archive pages
- [ ] Toast notification shows when content loads
- [ ] Handles missing/invalid content IDs gracefully
