# Workspace Refactor Plan

## Goal
Replace the current Dashboard → Create workflow with a unified 5-tab workspace for each project.

## Current Structure (Problems)
```
Home → Dashboard (search & select) → Create (chat/generate/insights)
                                  ↓
                          Separate archive page
```

**Issues:**
- Unclear workflow with "Start Working" button
- Split between Dashboard and Create pages
- Actions hidden in dropdown menu
- Archive is separate from project context

## New Structure (Solution)
```
Home → Workspace (5 tabs always visible)
  ├── Selection    (search & select videos)
  ├── Insights     (video analytics)  
  ├── Chat         (chat with videos)
  ├── Write        (generate content)
  └── Content Created (view project content)
```

## Tab Descriptions

### 1. Selection Tab
**Current**: Dashboard page content
- Search bar with suggestions
- Search result groups
- Selected videos section
- Context window tracker
- Add video manually button

### 2. Insights Tab  
**Current**: InsightsTab component from Create page
- Video duration breakdown
- Topic analysis
- Key themes
- Channel distribution

### 3. Chat Tab
**Current**: ChatTab component from Create page  
- Chat interface
- Message history
- Video context awareness

### 4. Write Tab
**Current**: GenerateTab component from Create page
- Content type selector
- Generation form
- Preview generated content
- Save to archive button

### 5. Content Created Tab
**New**: Filtered archive for current project
- List of all content generated for this project
- Search/filter within project content
- Preview, export, delete actions

## Implementation Plan

### Phase 1: Create New Workspace Page ✅
- [x] Rename "Archive" to "Content Created" everywhere
- [ ] Create `/app/workspace/page.tsx` with 5-tab layout
- [ ] Add tab routing (e.g., `/workspace?tab=selection&projectId=123`)

### Phase 2: Extract Selection Component
- [ ] Create `/components/workspace/SelectionTab.tsx`
- [ ] Move dashboard search/selection logic into it
- [ ] Keep all existing functionality

### Phase 3: Move Existing Tab Components
- [ ] Move `ChatTab` → workspace tabs
- [ ] Move `GenerateTab` → workspace tabs (rename to WriteTab)
- [ ] Move `InsightsTab` → workspace tabs
- [ ] All components already exist, just need integration

### Phase 4: Create Content Created Tab
- [ ] Create `/components/workspace/ContentCreatedTab.tsx`
- [ ] Filter archive content by `currentProjectId`
- [ ] Reuse ContentCard components

### Phase 5: Update Navigation & Routes
- [ ] Update Home page: Search → `/workspace?tab=selection&topic=X`
- [ ] Update Projects page: Open project → `/workspace?projectId=X`
- [ ] Update user menu: Dashboard → Workspace
- [ ] Remove old `/dashboard` and `/create` routes (or redirect)

### Phase 6: Update Header/Breadcrumbs
- [ ] Breadcrumbs: `Home > {Project Name} > {Tab Name}`
- [ ] Tab state persists in URL
- [ ] Back button goes to Projects or Home

## Component Architecture

```
/app/workspace/page.tsx
├── <Header />
├── <Breadcrumbs />
├── <TabNavigation>
│   ├── Selection
│   ├── Insights  
│   ├── Chat
│   ├── Write
│   └── Content Created
└── <TabContent>
    ├── <SelectionTab /> (video search/selection)
    ├── <InsightsTab /> (existing component)
    ├── <ChatTab /> (existing component)
    ├── <WriteTab /> (GenerateTab renamed)
    └── <ContentCreatedTab /> (new - filtered archive)
```

## URL Structure

```
/workspace?tab=selection&projectId=abc123&topic=python
/workspace?tab=chat&projectId=abc123
/workspace?tab=write&projectId=abc123
/workspace?tab=content&projectId=abc123
```

## Benefits

✅ **Clear workflow** - 5 tabs always visible, no hidden actions  
✅ **All-in-one** - Everything for a project in one place  
✅ **Progressive** - Selection → Insights → Chat → Write → Review  
✅ **Context aware** - Content Created tab shows project content  
✅ **Simpler navigation** - No more Dashboard/Create split  

## Migration Strategy

1. Build new workspace page alongside existing pages
2. Test thoroughly with real workflows
3. Update landing page to route to new workspace
4. Keep old routes as redirects for a while
5. Eventually remove old dashboard/create pages

## Naming Conventions

- **Archive** → **Content Created** (everywhere)
- **Dashboard** → **Workspace** (in navigation)
- **Create** → **Workspace** (unified)
- **Generate** → **Write** (clearer intent)

## Open Questions

1. Should workspace be accessible without a project? (Answer: Yes, auto-create project on first video selection)
2. What happens if user tries to chat/write without selecting videos? (Answer: Show message "Select videos in Selection tab first")
3. Should tabs be disabled until videos are selected? (Answer: No, just show helpful messages)

## Testing Checklist

- [ ] Search and select videos in Selection tab
- [ ] Switch between tabs with videos selected
- [ ] Chat functionality works in Chat tab
- [ ] Generate content in Write tab
- [ ] Content appears in Content Created tab
- [ ] URL updates when switching tabs
- [ ] Breadcrumbs reflect current location
- [ ] Project auto-saves on video selection
- [ ] Content is associated with correct project
- [ ] Old links/redirects work

## Estimated Complexity

**High** - This touches many files and requires careful state management, but the payoff is huge for UX clarity.

Most components already exist, so it's more about reorganization than new features.
