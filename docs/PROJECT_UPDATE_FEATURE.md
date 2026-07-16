# Project Update Feature

*Updated: November 7, 2025*

## Problem Solved

**Before:** Every time you clicked "Save Project", it created a new project, even if you were working on an existing one.

**After:** The app now detects if you're working on an existing project and updates it instead of creating duplicates.

## How It Works

### Tracking Current Project

The dashboard now tracks:
- `currentProjectId` - ID of the project being worked on (if any)
- `currentProjectName` - Name of the current project

### Behavior

#### Scenario 1: New Search from Landing Page
```
User clicks "Start Learning" on home page
→ Opens dashboard with timestamp (?t=123456)
→ currentProjectId = null
→ Click "Save Project" = Creates NEW project
→ currentProjectId = new project ID
→ Click "Save Project" again = UPDATES same project
```

#### Scenario 2: Loading Existing Project
```
User clicks project card on home page
→ Opens dashboard with ?projectId=abc123
→ currentProjectId = abc123
→ currentProjectName = "React Hooks"
→ Click "Save Project" = UPDATES project abc123
```

#### Scenario 3: After First Save
```
User starts new search
→ Selects videos
→ Click "Save Project" = Creates NEW project
→ currentProjectId = xyz789
→ Add more videos
→ Click "Save Project" = UPDATES project xyz789 (not creating new)
```

## UI Changes

### Save Dialog

**Create Mode:**
- Title: "Save Project"
- Description: "Save your video selection to access it later."
- Button: "Save Project"
- Name field: Pre-filled with topic

**Update Mode:**
- Title: "Update Project"
- Description: "Update your project with the current video selection."
- Button: "Update Project"
- Name field: Pre-filled with existing project name

## Implementation Details

### Dashboard State
```typescript
const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
const [currentProjectName, setCurrentProjectName] = useState<string>('');
```

### When Project ID is Set
1. **Loading from URL:** When `?projectId=xxx` is present
2. **After first save:** When user saves for the first time

### When Project ID is Cleared
1. **New search:** When user starts fresh search from home page (has `?t=timestamp`)
2. **Back to home:** When user navigates away

### SaveProjectDialog Props
```typescript
interface SaveProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
  videos: SelectedVideo[];
  topic: string;
  projectId?: string | null;     // NEW: For update mode
  projectName?: string;           // NEW: Pre-fill name
  onSaved?: (projectId: string) => void;
}
```

### Logic Flow
```typescript
const isUpdateMode = !!projectId;

if (isUpdateMode && projectId) {
  // Update existing project
  await updateProject(projectId, { ...data });
} else {
  // Create new project
  const newId = await createProject({ ...data });
  setCurrentProjectId(newId); // Track for future updates
}
```

## Testing Scenarios

### Test 1: Create Then Update
1. Start new search for "React"
2. Select 3 videos
3. Click "Save Project"
4. Name it "React Learning"
5. Click Save → Creates new project
6. Select 2 more videos (5 total)
7. Click "Save Project"
8. Should show "Update Project" dialog
9. Click Update → Updates existing project (not creating new)
10. Check Firestore → Only 1 project exists with 5 videos

### Test 2: Load Then Update
1. Click existing project from home page
2. Dashboard loads with project videos
3. Remove 1 video
4. Click "Save Project"
5. Should show "Update Project" with existing name
6. Click Update
7. Project updated with new video list

### Test 3: Multiple Projects
1. Create "Project A" with 3 videos
2. Go home (click Back)
3. Start new search for different topic
4. Select 2 videos
5. Click "Save Project"
6. Should show "Save Project" (create mode)
7. Name it "Project B"
8. Creates NEW project (not updating Project A)

### Test 4: New Search Clears Project
1. Load existing project
2. In dashboard, go Back to home
3. Start completely new search with timestamp
4. Select videos
5. Click "Save Project"
6. Should be in create mode (not update)
7. Creates new project

## Benefits

✅ **No duplicate projects** - Updates existing instead of creating new
✅ **Clear intent** - Dialog title shows "Update" vs "Save"
✅ **Smart detection** - Knows when you're working on existing project
✅ **Fresh start respected** - New searches still create new projects
✅ **Better UX** - Less clutter in project list

## Edge Cases Handled

1. **User loads project, adds videos, saves** → Updates original
2. **User loads project, removes all videos, saves** → Updates with empty list (project still exists)
3. **User creates project, immediately saves again** → Updates (doesn't duplicate)
4. **User goes Back then returns** → Project ID cleared, new save creates new project
5. **User manually changes URL projectId** → Loads that project for updating

## Files Modified

1. `/app/dashboard/page.tsx`
   - Added `currentProjectId` and `currentProjectName` state
   - Set project ID when loading from URL
   - Clear project ID on new search
   - Pass to SaveProjectDialog

2. `/components/projects/SaveProjectDialog.tsx`
   - Added `projectId` and `projectName` props
   - Added `isUpdateMode` logic
   - Conditional UI text (Save vs Update)
   - Calls `updateProject` or `createProject` based on mode

## Future Enhancements

- Show "unsaved changes" indicator
- Confirm before discarding changes
- Auto-update on video changes
- "Save As" option (update vs create copy)
- Project version history

---

**Status:** Working ✅
**Build:** Passing ✅
**Tested:** Ready for user testing
