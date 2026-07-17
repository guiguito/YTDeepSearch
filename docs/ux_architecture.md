# UX Architecture

## Brand Strategy

### Brand Value

- **Confidence through clarity**  
  The app curates the most relevant YouTube videos for a topic and makes its choices understandable. Users see:
  - A focused set of videos rather than a raw search dump.
  - AI-assisted selection with visible reasoning and scores.
  - Analytics and content derived only from the videos they selected.

- **Momentum for learners and teams**  
  The product is a continuous lane from "I have a topic" to "I have finished content":
  - Home: enter a topic and immediately get a workspace seeded for that intent.
  - Workspace: stay in one place to select, analyze, chat, and write.
  - Projects & Archive: quickly resume or reuse past work.

- **Responsible intelligence**  
  AI is framed as an assistant, not an oracle:
  - All outputs are grounded in user-selected videos.
  - Content is kept in markdown and can be reviewed, edited, and exported.
  - Users retain control over which videos, models, and outputs are used.

### App Pitch

YouTube Deep Search is a workspace for learning and content creation from YouTube videos.

Start with any topic and the app will:
- Find and recommend relevant videos.
- Help you select a small, high-quality set.
- Analyze that set with analytics and conversational AI.
- Turn your findings into structured content (threads, posts, articles, reports) you can save, export, or iterate on.

It’s built for students, educators, and content teams who want to spend less time hunting for good videos and more time learning, teaching, or publishing.

### Brand Palette & Tone

The visual language should feel like a modern study/workspace: thoughtful, slightly academic, and calm.

**Color Tokens (Conceptual Palette)**

| Token | Hex | Usage |
|-------|-----|-------|
| **Campus Navy** | `#0F172A` | Primary dark background and typography for headers; anchor for dark mode and hero gradients. |
| **Learning Blue** | `#2563EB` | Primary accent (Tailwind `primary` analogue) for CTAs, active tabs, focus states. |
| **Seminar Sky** | `#38BDF8` | Secondary accent for icons, badges, and highlight chips. |
| **Workshop Coral** | `#F97360` | Emphasis on AI activity (smart selection, streaming), warnings, and progress. |
| **Scholar Gold** | `#F59E0B` | Positive/confirmation states, subtle badges, and achievements. |
| **Chalk White** | `#F5F7FF` | Light-mode canvases, cards, and tooltip backgrounds. |

**Implementation Notes**

- **Light mode** uses soft slate backgrounds with white cards; **dark mode** uses deep slate with slightly lighter surfaces.
- Primary CTAs and active tabs use a **blue–purple gradient** (matching the existing `Header` and Home hero) or solid `primary` color with clear contrast.
- Icons from `lucide-react` should be minimal, line-based, and used to:
  - Anchor navigation (tabs, cards, buttons).
  - Reinforce status (loading, success, empty states).
- Typography uses a clean sans-serif system (Geist) with:
  - 16px base body text.
  - 20–24px section headings.
  - 32–40px hero titles.


## Screen UX Specifications

The app centers on five user-facing areas:

1. Home (Topic Discovery)
2. Workspace (Research & Creation Hub)
   - Selection tab
   - Insights tab
   - Chat tab
   - Write tab
   - Content Created tab
3. Projects (Project Library)
4. Archive (Global Content Repository)
5. Authentication & Global Navigation (Header, Auth Modal, User Menu)

Routes use the Next.js App Router under `app/`:

- `/` → Home
- `/workspace` → Workspace with tab query (`tab=selection|insights|chat|write|content`)
- `/projects` → Projects
- `/archive` → Archive (optionally scoped by `?projectId=`)
- `/dashboard`, `/chat`, `/generate`, `/create` → Redirect helpers into `/workspace` with the right tab.


### Home (Topic Discovery)

**Purpose**  
Give users a calm, focused entry point to:
- Understand the value of the app.
- Enter a topic they want to learn about.
- Start a new workspace with minimal friction.
- For signed-in users, quickly resume work via recent projects/content.

**Key Features (as implemented)**

- **Hero header** with:
  - App name "YouTube Deep Search" and subline "Learn smarter with AI-powered video curation".
  - Gradient title (blue→purple) and iconography to signal AI + video.
  - A compact top bar containing:
    - App mini-logo (video icon).
    - Either a `Login` button or a user avatar/menu (depending on auth state).

- **Topic search form**:
  - Large, centered input with a leading Search icon.
  - Placeholder: "What do you want to learn about from YouTube videos?" to keep the mental model anchored on learning.
  - Submit CTA: `Start Learning`, full-width on desktop card.
  - Inline validation: button disabled when the input is blank or while loading.

- **Autocomplete & suggestions**:
  - `SearchSuggestions` dropdown under the input, toggled by focus and typing.
  - Suggestion click fills the input and may trigger a search.

- **Example topics** (chips):
  - Set of suggested topics (e.g., "React Hooks", "Machine Learning").
  - Chip click back-fills the search input.

- **Feature highlights**:
  - Three cards: Smart Selection, Generate Reports, Chat with Videos.
  - Serve as both education and reassurance about capabilities.

- **Recent activity for signed-in users**:
  - `Recent Projects` block with link to `/projects`.
  - `Recent Content Created` block with link to `/archive`.

- **Authentication modal integration**:
  - If a user submits the search while unauthenticated:
    - The `AuthModal` opens inline.
    - On successful sign-in, the search continues automatically and navigates to `/workspace` with the topic.

**UX Priorities**

- **Single focal task**: Enter a topic and start learning. All other elements (feature cards, recent lists) are visually secondary.
- **Respect unfinished work**: Returning users immediately see recent projects/content to encourage continuation over starting from scratch.
- **Smooth auth gating**: Authentication is a lightweight modal;
  - Do not redirect away from the home hero.
  - After auth, continue the flow that was interrupted (search → workspace).
- **Accessibility**:
  - Input and button are keyboard-first.
  - Autocomplete list is dismissible and does not trap focus.

**Design Notes**

- Layout:
  - Centered column with max width ~`max-w-2xl`.
  - Generous vertical spacing between hero, search, feature cards, and footer.
- Visual hierarchy:
  - Hero title and search form form a strong vertical stack.
  - Feature cards and example chips sit below the primary interaction line.
- Responsiveness:
  - On small screens, stacks everything vertically with full-width input and CTA.
  - On larger screens, three-column layout for feature cards.
- The footer is subtle (small text) and always below the fold.


### Workspace (Research & Creation Hub)

The workspace is the main area where users spend time. It acts as a multi-step but non-linear flow:

1. **Selection** – choose videos.
2. **Insights** – understand the set.
3. **Chat** – ask questions about the set.
4. **Write** – generate structured content.
5. **Content Created** – review outputs for the current project.

#### Global Workspace Layout

**Header & Top Bar**

- Fixed `Header` at the very top:
  - App title with gradient wordmark.
  - User menu with navigation links (Workspace, Projects, Content Created) and Sign Out.

- Sticky **Workspace top bar** under the header:
  - Breadcrumbs: `Home / [Project Name or Topic / Workspace]`.
  - Topic and selected video count summary.
  - AI Model selector, aligned to the right, controlling the model across Chat/Write.
  - Slight translucent background with border for layering on scroll.

**Tabs Navigation**

- A `TabsList` with five tabs:
  - `Selection` (Search icon)
  - `Insights` (BarChart icon)
  - `Chat` (MessageSquare icon)
  - `Write` (PenLine icon)
  - `Content Created` (FileText icon)
- Tabs are synchronized with the `tab` query parameter to support deep linking.
- Active tab uses primary background and white text; inactive tabs remain neutral but legible.

**Empty States & Guards**

- Insights/Chat/Write/Content Created show prominent empty-state cards when prerequisites are missing:
  - For example, no videos selected, or no project yet.
  - Each empty state includes an icon, short explanation, and CTA button to jump back to `Selection`.

#### Selection Tab (Video Discovery & Curation)

**Role**  
Help users go from a topic to a curated, manageable set of relevant videos, with minimal manual search overhead.

**Key Features**

- **Selected Videos panel** at the top:
  - Shows all videos currently selected for the workspace.
  - Uses a responsive grid of video cards with key metadata.
  - AI-selected videos are labeled and can display reasoning and scores.
  - `Clear All` action to reset the selection.
  - `+` button opens a dialog for manually adding a video by URL/ID.

- **Context window tracker**:
  - Shows token usage and transcript loading status for selected videos.
  - Communicates when the system is still pulling transcripts in the background.

- **Topic search bar**:
  - Single primary search input:
    - Bound to the current topic or URL `topic` param.
    - Leading search icon, search button on the right.
  - Autocomplete suggestions appear as the user types.
  - Submitting the form triggers:
    - Saving the query to search history (if logged in).
    - Either:
      - Direct search with the typed query, or
      - Multi-query generation (depending on entry path and flags).

- **Recommendations**:
  - A set of recommended search phrases that sit below the search bar.
  - Clicking a recommendation transfers it into the search flow and runs the search.

- **Search result groups**:
  - For generated queries, each query becomes a collapsible card/group:
    - Header with the query, reason, and type (direct/foundational/practical/advanced).
    - List of videos with core metadata.
    - Controls: sort by relevance/date/views/duration; load more.
  - `SearchResultCard` displays within a card-like container with consistent padding.

- **AI Smart Selection**:
  - When results arrive, a background process samples the top N videos and calls a smart-selection endpoint.
  - Top candidates (up to a small number) are auto-selected with reasoning and scores.
  - Info banner indicates when AI is analyzing and selecting.

- **Project auto-save/update**:
  - When a signed-in user has selected videos and a topic, a project is created automatically if none exists.
  - Subsequent changes to the selection update the project’s video set, duration, and thumbnail.

**UX Priorities**

- Keep the user focused on the **selected set**, not overwhelmed by raw search results.
- Make it obvious when AI is doing work on their behalf (query generation, smart selection) and when it is done.
- Avoid losing work: auto-create and update projects transparently.
- Support revisiting a project via URL (`?projectId=`) and reconstructing the selection from saved data.

**Design Notes**

- The page is strongly card-based to manage dense information:
  - Selected videos, context tracker, search bar, recommendations, AI status, and result groups are all in separate cards with consistent spacing.
- Spacing:
  - 16px internal padding on most cards.
  - 16–24px vertical separation between stacked sections.
- On mobile, grids collapse into a single column; search and selected videos remain vertically stacked with primary CTA always visible.


#### Insights Tab (Collection Analytics)

**Role**  
Provide at-a-glance analytics for the selected video set, so users understand coverage, scale, and range.

**Key Features**

- Summary cards for:
  - Total videos.
  - Total views and average views.
  - Total duration and average duration.
  - Unique channel count.

- Top Channels section:
  - Ranked list of channels with badge showing count of videos per channel.

- Extremes:
  - Most vs. least viewed video.
  - Longest vs. shortest video.

- Publication timeline:
  - Oldest and newest publish dates.
  - Time span in days between them.

- Collection summary paragraph linking these stats back to the topic.

**UX Priorities**

- Say "what this collection is" in one scan:
  - How big, how popular, how spread out in time, and how varied in channel sources.
- Provide useful talking points for reports or content (e.g., "most viewed", "span of coverage").
- If no videos are selected, show a clear empty state prompting the user to go back to Selection.

**Design Notes**

- Use a **grid of cards** with icons and large numerals for headline stats.
- Typography emphasizes primary metrics (e.g., counts) with smaller, muted annotations below.
- Backgrounds for summary sections can use subtle blue/purple tints to differentiate from regular cards.


#### Chat Tab (Conversational Analysis)

**Role**  
Allow users to ask natural-language questions about their selected video set and keep a persistent, project-linked conversation.

**Key Features**

- Conversation area:
  - Scrollable column of messages.
  - User messages right-aligned with solid primary background.
  - Assistant messages left-aligned on neutral card backgrounds.
  - Assistant messages support full markdown rendering (lists, tables, code, etc.).

- Icebreaker questions:
  - When there are selected videos but no messages, the tab shows AI-generated topical starters.
  - Clicking an icebreaker sends it immediately as a question.

- Message composition:
  - Single-line input at the bottom with `Send` button.
  - Disabled while streaming or when there are no selected videos.

- Streaming responses:
  - Assistant messages stream in token-by-token with a subtle blinking indicator.
  - Error states are represented as friendly error text within the assistant bubble.

- Conversation persistence:
  - Conversations are tied to the current project via `chat history` helpers.
  - Messages are saved as the user interacts; returning to the project restores history.

**UX Priorities**

- Feel like a **chat about this specific collection** — not a generic chatbot.
- Provide a low-friction "first question" (icebreakers) so users are never staring at an empty chat window.
- Avoid losing context: ensure conversations are recoverable when re-entering the workspace.

**Design Notes**

- Visual distinction between user and assistant messages is strong (color and alignment) to help scanning.
- Message bubbles should maintain comfortable line length; on large screens, cap width to ~70ch.
- The input footer is sticky at the bottom of the viewport for continuous access.


#### Write Tab (Content Generation & Editing)

**Role**  
Turn the selected videos and topic into structured written outputs tailored to different channels (threads, posts, articles, reports), and support editing, history, exporting, and illustration.

**Key Features**

- Content type selection:
  - When no content has been generated yet, the tab shows:
    - Suggested content types (e.g., Twitter thread, blog post, report) based on topic and video count.
    - A categorized list of all available types (social, article/tutorial, report/analysis).
  - Clicking a type opens a dialog for fine-tuning and then starts generation.

- Streaming generation:
  - Content streams in live in markdown, with a "Streaming" indicator.
  - Once completed, the content is stored in a local list of generated outputs.

- Multi-version content management:
  - Each piece of content tracks versions and current version.
  - Users can toggle between preview and edit modes.
  - Editing creates new versions and preserves previous ones.

- Export & sharing:
  - Export to Markdown, PDF, and DOCX.
  - Copy-to-clipboard.
  - Quick-share shortcuts to social platforms (via links) for convenience.

- Save to "Content Created" / Archive:
  - When ready, users can save a piece to the global archive.
  - Saved items carry topic, video IDs, project association, and custom instructions.

- Illustration support:
  - Once a piece has been saved, the user can create AI-generated illustrations linked to the content.
  - Default illustration can be set and later used in Archive/Content cards.

**UX Priorities**

- Make content generation feel **guided but flexible**:
  - Provide strong defaults (suggested types).
  - Allow repeat generation and new variants without losing previous outputs.
- Ensure users retain ownership of wording:
  - Easy editing with version history.
  - No destructive overwrites; all revisions kept.
- Close the loop from "generated" to "usable": exports and archive are first-class.

**Design Notes**

- Top toolbar for actions:
  - Generate another content, history, save, edit/preview toggle, illustration, export, copy, share.
  - Use compact buttons with icons to keep the bar dense but readable.
- Main body uses markdown styling consistent with Archive and Chat for familiarity.


#### Content Created Tab (Project-Scoped Content View)

**Role**  
Show only the content that was generated for the current project, with filters, search, and quick access to edit in the workspace.

**Key Features**

- Project-scoped content list:
  - Filters archive contents by `projectId`.
  - Only shows items associated with the active project.

- Search & filter controls:
  - Text search across title, content body, and topic.
  - Type filter using available content types for the project.
  - Sort controls (newest, oldest, title).

- Cards:
  - Each card shows icon, title, type, created-at, topic, video count, and a short text preview.
  - Actions: View, Edit (sends user to Write tab with `editContentId`), Delete.

- Empty and loading states:
  - Loading indicator when fetching.
  - Empty state card when no content exists yet.

**UX Priorities**

- Help users understand **what has already been produced** for this project before they generate more.
- Provide quick affordances to refine content (edit) or move to other formats (via Write tab).

**Design Notes**

- Layout mirrors the global Archive for consistency but scoped to the project.
- Cards use image slots to show default illustrations when available.


### Projects (Project Library)

**Purpose**  
Provide a library view over all projects created from video selections, optimized for scanning, search, and quick resumption.

**Key Features**

- Summary stats in header:
  - Total projects.
  - Projects created this week.
  - Cumulative video count across projects.

- Search and sort controls:
  - Text search over project name, topic, and description.
  - Sort toggle (recent/oldest) plus dropdown for recent/oldest/name.

- Project cards:
  - Thumbnail preview from the first video when available.
  - Name, description or topic, created date.
  - Stats: video count, total duration, created-at date.
  - Optional tags row.
  - Actions: `Open Project` (goes to `/workspace?projectId=…&tab=selection`), `Delete` with confirmation.

- Empty and no-results states:
  - If the user has no projects, friendly empty state with CTA to create first project via Home.
  - If filters yield no matches, show a "no results" state with clear reset option.

**UX Priorities**

- Make it trivial to **resume** a project by clicking anywhere reasonable on the card (thumbnail or title).
- Keep destructive actions (delete) explicit, with confirmation and error handling.
- Provide a sense of progress (stats) without overwhelming users.

**Design Notes**

- Uses a 1–3 column responsive grid.
- Card hover adds a subtle shadow to signal clickability.
- Search/sort controls are grouped into a single card above the grid to keep the layout structured.


### Archive (Global Content Repository)

**Purpose**  
Serve as a unified archive for all generated content across projects, with the ability to filter by type and project and open items for detailed reading or further editing.

**Key Features**

- Global vs project-scoped modes:
  - Without `projectId`, shows all content created.
  - With `?projectId=…`, filters down to items for that project and adapts breadcrumbs and title.

- Metrics and header:
  - Shows total items, items created this week, and number of unique content types.
  - Breadcrumbs reflect entry point (Home → Content Created or Home → Projects → Project → Content).

- Search and filters:
  - Text search across title, content, topic.
  - Type filter dropdown backed by `CONTENT_TYPES`.
  - Sort controls (newest, oldest, title) with icon toggle for direction.
  - "Clear All" filters when any are active.

- Content grid:
  - Cards similar to project-scoped `ContentCreatedTab` but across all projects.
  - Each card supports View, Edit (which opens Write tab in workspace), Delete, Copy, and Export (MD/PDF/DOCX).

- Detail modal:
  - When viewing an item:
    - Title, topic badge, created-at date.
    - Default illustration if set.
    - Full markdown-rendered content with headings, lists, tables, and code.

**UX Priorities**

- Treat the archive as a **knowledge base** the user owns:
  - Easy to search, filter, and reuse content.
  - Safe deletion with clear feedback.
- Provide continuity across surfaces:
  - Editing always routes through the Write tab to reuse the same editing UI.

**Design Notes**

- Top third of the layout is dedicated to filters and stats; the list sits below.
- Cards and modals use the same markdown styling as Write/Chat to keep reading consistent.


### Authentication & Global Navigation

Authentication and navigation are integrated into the main flows rather than separate stand-alone screens.

**Header & User Menu**

- Appears on Workspace, Projects, and Archive (Home uses a lighter header variant).
- Components:
  - Left: app title linking to `/`.
  - Right: `UserMenuWithNav` showing avatar, name, and a dropdown.
- Dropdown items:
  - `Workspace` → `/workspace`.
  - `Projects` → `/projects`.
  - `Content Created` → `/archive`.
  - `Preferences` → preferences modal.
  - `Sign out` with loading state.

**Auth Modal**

- Triggered on Home when a protected action requires auth (starting a search).
- Behavior:
  - Blocks underlying interaction while open.
  - On successful Google sign-in, closes and resumes the previously intended action (navigating to workspace with topic).
  - Shows inline errors in a compact alert row when sign-in fails.

**UX Priorities**

- **Minimize disruption**: no full-page redirects for sign-in; keep auth flows inline with the task.
- **Maintain context**: always resume the flow that triggered auth once the user is signed in.
- **Clarity of state**: clearly distinguish between logged-in (avatar + menu) and logged-out (Login button) states across the app.

**Design Notes**

- Auth modal uses center alignment and brand icon, with a single primary action (Continue with Google).
- The header is sticky and semi-translucent over gradient backgrounds, giving a sense of continuity as users scroll.

