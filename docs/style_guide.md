# NovaMuse Style Guide

## Overview
- **Design philosophy**: Modern hero storytelling, chip-based exploration, bold-yet-minimal data canvases, futuristic modal storytelling, and seamless light/dark parity keep AI-generated insights legible across marketing and workspace flows.@docs/design/home.html#40-99 @docs/design/projects.html#55-218 @docs/design/archive.html#47-268
- **Technology stack**: Next.js 15 (App Router), React 19, strict TypeScript, Tailwind CSS v4, shadcn/ui, lucide-react, Firebase Auth + Firestore, and Markdown rendering via `react-markdown` + `remark-gfm`.@docs/make_style_guide.md#12-17
- **Files analyzed (3)**: `docs/design/home.html`, `docs/design/projects.html`, `docs/design/archive.html`.@docs/design/home.html#1-100 @docs/design/projects.html#1-221 @docs/design/archive.html#1-269
- **Brand values & principles**:
  - **Clarity first** through high-contrast headings, muted support text, and `max-w-*` containers in every layout.@docs/design/home.html#40-99 @docs/design/projects.html#85-205 @docs/design/archive.html#87-225
  - **Momentum** using hover translations (`hover:-translate-y-1`) and shadow ramps on cards to suggest interactivity.@docs/design/projects.html#134-192 @docs/design/archive.html#146-223
  - **Human + AI partnership** highlighted with rounded radii, conversational copy, and Material Symbols icons embedded throughout flows.@docs/design/home.html#45-95 @docs/design/projects.html#65-170 @docs/design/archive.html#61-214
  - **System thinking** enforced via shared radius tokens (8/12/16 px) and mirrored palette extensions defined in Tailwind config for each screen.@docs/design/home.html#10-35 @docs/design/projects.html#10-37 @docs/design/archive.html#10-45

## Color Palette

### Brand Colors (from art direction)
| Name | Hex | Tailwind utility | Usage |
| --- | --- | --- | --- |
| Primary Purple | `#7B2CBF` | `text-[#7B2CBF]`, `bg-[#7B2CBF]`, gradient stops | Signature AI highlights for future hero gradients.@docs/make_style_guide.md#18-25
| Deep Lavender | `#9D4EDD` | `bg-[#9D4EDD]`, `border-[#9D4EDD]` | Secondary fills or gradient midpoints when richer depth is needed.@docs/make_style_guide.md#18-25
| Cyber Cyan | `#00D9FF` | `text-[#00D9FF]`, `bg-[#00D9FF]` | Accent pulses, pill glows, info states on dark backgrounds.@docs/make_style_guide.md#18-25
| Signal Cyan | `#0096FF` | `hover:bg-[#0096FF]`, `ring-[#0096FF]` | Hover + focus states to reinforce interactivity.@docs/make_style_guide.md#18-25
| Nova Magenta | `#FF006E` | `text-[#FF006E]`, `bg-[#FF006E]` | Alerts, recording badges, emphasis chips.@docs/make_style_guide.md#18-25

### Experience Colors
| Token | Hex | Tailwind utility | Usage contexts |
| --- | --- | --- | --- |
| Learning Blue | `#3B82F6` | `text-primary`, `bg-primary`, `focus:ring-primary` | Landing hero CTA, icon tiles, form focus states.@docs/design/home.html#47-95
| Campus Navy Light | `#F3F4F6` | `bg-background-light` | Light-mode landing shell and cards.@docs/design/home.html#14-41
| Campus Navy Dark | `#111827` | `bg-background-dark`, `text-gray-100` | Dark-mode landing background + heading contrast.@docs/design/home.html#16-95
| Seminar Sky Light | `#6B7280` | `text-seminar-sky-light` | Helper copy + search icon in light mode.@docs/design/home.html#67-72
| Seminar Sky Dark | `#9CA3AF` | `dark:text-seminar-sky-dark` | Helper copy + icons on dark surfaces.@docs/design/home.html#60-72
| Archive Primary | `#196EE6` | `bg-primary`, `text-primary` | Archive nav highlight, CTA fills, icon tiles.@docs/design/archive.html#15-223
| Archive Background Light | `#F6F7F8` | `bg-background-light` | Archive shell background in light mode.@docs/design/archive.html#16-89
| Archive Background Dark | `#111821` | `bg-background-dark` | Archive shell background in dark mode.@docs/design/archive.html#18-225
| Card Light | `#FFFFFF` | `bg-card-light` | Light cards, toolbars, modal body surfaces.@docs/design/archive.html#19-266
| Card Dark | `#1E293B` | `bg-card-dark` | Dark cards + modal panels.@docs/design/archive.html#20-266
| Border Light | `#DCE0E5` | `border-border-light` | Card outlines, dividers, modal trim.@docs/design/archive.html#25-266
| Border Dark | `#334155` | `border-border-dark` | Dark-mode structural lines.@docs/design/archive.html#26-266
| Text Primary Light | `#111418` | `text-text-primary-light` | Archive headings + body copy.@docs/design/archive.html#52-205
| Text Secondary Light | `#637288` | `text-text-secondary-light` | Metadata + helper copy.@docs/design/archive.html#52-214
| Workspace Primary | `#0A3D62` | `bg-primary`, `text-primary` | Projects CTA button + nav highlight.@docs/design/projects.html#15-93
| Workspace Accent | `#FF6B6B` | `text-accent`, `hover:text-accent` | Delete icons + emphasis actions on cards.@docs/design/projects.html#146-187
| Workspace Background Light | `#F9FAFB` | `bg-background-light` | Projects shell background.@docs/design/projects.html#18-85
| Workspace Surface Light | `#FFFFFF` | `bg-surface-light` | Cards, nav shell, search inputs (light mode).@docs/design/projects.html#55-140
| Workspace Surface Dark | `#1F2937` | `bg-surface-dark` | Dark-mode equivalents for cards/nav.@docs/design/projects.html#21-140
| Workspace Border Light | `#E5E7EB` | `border-border-light` | Card borders, toolbar outlines, filters.@docs/design.projects.html#55-166
| Workspace Border Dark | `#374151` | `border-border-dark` | Dark-mode borders.@docs/design.projects.html#55-166
| Workspace Subtle Light | `#6B7280` | `text-subtle-light`, placeholders | Secondary text + placeholders in light mode.@docs/design.projects.html#24-140
| Workspace Subtle Dark | `#9CA3AF` | `text-subtle-dark` | Secondary text + placeholders in dark mode.@docs/design.projects.html#25-140

### Functional Colors
| Semantic role | Utilities | Usage |
| --- | --- | --- |
| Success | `bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-200` | Archive topic chips for “Climate Tech” success context.@docs/design.archive.html#185-195
| Warning | `bg-yellow-100 dark:bg-yellow-900/50 text-yellow-800 dark:text-yellow-200` | History chip on archive cards representing cautionary topics.@docs/design.archive.html#210-214
| Info | `bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200` | Archive topic tags + modal metadata badges.@docs/design.archive.html#158-238
| Danger/Accent | `text-accent hover:text-accent`, `bg-primary/10 text-primary` | Delete icons in projects grid and destructive nav states.@docs/design.projects.html#146-187 @docs/design.archive.html#61-84

### Gradients
Gradients are not yet implemented. When adding them, base `bg-gradient-to-*` stops on the purple/cyan palette above to maintain parity.

### Color Usage Guidelines
1. **Dual-tone shells** pair calm backgrounds (`bg-background-light`, `bg-card-dark`) with saturated CTAs so content stays primary.@docs/design.home.html#40-99 @docs/design.archive.html#103-223
2. **Opacity overlays** like `bg-primary/10` for icon tiles and `bg-black/50` for modals retain clarity while layering depth.@docs/design.archive.html#146-268
3. **State contrast** relies on hover/focus utilities (`hover:bg-primary/90`, `focus:ring-primary`, `hover:text-accent`) to exceed WCAG contrasts.@docs/design.home.html#61-64 @docs/design.projects.html#88-190
4. **Dark-mode mirroring**: every neutral token has `dark:` twins in the same components; keep them in sync when expanding the system.@docs/design.archive.html#47-268

## Typography

### Font Families
| Role | Token | Source |
| --- | --- | --- |
| Marketing/onboarding | `font-display` → Inter | Google Fonts import in `home.html` plus global body font rule.@docs/design.home.html#6-37
| Product UI | `font-display` → Space Grotesk | Google Fonts import shared across projects and archive dashboards.@docs/design.projects.html#6-37 @docs/design.archive.html#8-45

### Font Scale
| Class | rem | px | Line-height | Usage |
| --- | --- | --- | --- | --- |
| `text-xs` | 0.75 | 12 | 1rem | Pill timestamps + metadata on archive cards.@docs/design.archive.html#153-214
| `text-sm` | 0.875 | 14 | 1.25rem | Navigation labels, chips, inputs, modal metadata.@docs/design.projects.html#65-140 @docs/design.archive.html#61-214
| `text-base` | 1 | 16 | 1.5rem | Body copy in hero paragraphs and card descriptions.@docs/design.home.html#55-94
| `text-lg` | 1.125 | 18 | 1.75rem | Feature card titles and workspace card headings.@docs/design.home.html#73-95 @docs/design.projects.html#134-192
| `text-xl` | 1.25 | 20 | 1.75rem | Modal titles + archive stat labels.@docs/design.archive.html#103-233
| `text-2xl` | 1.5 | 24 | 2rem | KPI digits inside stat cards.@docs/design.archive.html#103-115
| `text-3xl` | 1.875 | 30 | 2.25rem | Archive page title.@docs/design.archive.html#96-100
| `text-4xl` | 2.25 | 36 | 2.5rem | Projects page heading + hero base size.@docs/design.projects.html#88-94 @docs/design.home.html#55-57
| `text-5xl` | 3 | 48 | 1 | Landing hero on medium screens.@docs/design.home.html#55-57
| `text-6xl` | 3.75 | 60 | 1 | Landing hero on large screens.@docs/design.home.html#55-57

### Font Weights
| Utility | Numeric weight | Usage |
| --- | --- | --- |
| `font-normal` | 400 | Long-form descriptions in cards and modal copy.@docs/design.archive.html#159-258
| `font-medium` | 500 | Nav labels, pills, secondary buttons, workspace stats labels.@docs/design.projects.html#65-140 @docs/design.archive.html#61-195
| `font-semibold` | 600 | Landing subtitles, login CTA text, feature headings.@docs/design.home.html#45-94
| `font-bold` | 700 | Card titles, CTA labels, KPI digits, modal titles.@docs/design.projects.html#88-190 @docs/design.archive.html#103-233
| `font-black` | 900 | Dashboard page headings for “Archive” and “My Projects.”@docs/design.archive.html#96-100 @docs/design.projects.html#88-94

### Typography Hierarchy
- **H1**: `text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight` for marketing hero; `text-4xl font-black tracking-[-0.033em]` for dashboard headings.@docs/design.home.html#55-57 @docs/design.projects.html#88-94 @docs/design.archive.html#96-100
- **H2/H3**: `text-2xl font-bold` for stat sections, `text-xl font-semibold` for modal headers and KPI labels.@docs/design.archive.html#103-233
- **Body**: `text-base text-gray-600 dark:text-gray-400` (landing) and `text-text-secondary-*` for supporting copy on dashboards.@docs/design.home.html#56-94 @docs/design.archive.html#153-214
- **Labels**: `text-sm font-medium text-text-secondary-*` for metadata, filters, nav items; `text-xs` for timestamps/pills.@docs/design.archive.html#61-214
- **Buttons**: Primary CTAs use `text-sm font-bold tracking-[0.015em]`; secondary actions rely on `text-sm font-medium`.

### Text Utilities
- Sentence case across UI; uppercase utilities are absent to keep copy conversational.@docs/design.projects.html#65-140
- Inputs use `placeholder:text-*` tokens for readability in both modes.@docs/design.home.html#61-64 @docs/design.projects.html#113-120
- Hero CTA uses `tracking-[0.015em]` for subtle spacing; metadata leverages `tracking-light` on stats numbers.@docs/design.archive.html#103-115 @docs/design.projects.html#88-100

### Font Pairing Analysis
- Heavy headings + tight tracking pair with muted `text-text-secondary-*` descriptions, creating clear hierarchy inside cards.@docs/design.archive.html#146-214
- Chips employ `text-xs`/`text-sm font-medium` with pill backs to contrast against neutral cards.@docs/design.archive.html#158-214 @docs/design.home.html#67-72
- Buttons mix `font-bold` text with saturated fills to emphasize calls-to-action without uppercase shouting.@docs/design.projects.html#88-190

## Spacing System

| Utility | Pixels | Usage |
| --- | --- | --- |
| `p-2 / px-2` | 8 | Icon-only buttons in archive card footers and modal close actions.@docs/design.archive.html#165-266
| `p-3` | 12 | Sidebar nav links (`px-3 py-2`) and pills for quick filters.@docs/design.archive.html#61-84 @docs/design.projects.html#65-82
| `p-4 / px-4` | 16 | CTA padding, toolbar spacing, card headers/footers.@docs/design.projects.html#88-170 @docs/design.archive.html#118-170
| `py-2.5 px-5` | 10 × 20 | Landing “Start Learning” button for comfortable tap targets.@docs/design.home.html#61-64
| `p-6` | 24 | Feature cards + KPI tiles across all dashboards.@docs/design.home.html#73-95 @docs/design.archive.html#103-170
| `p-8 / lg:p-10` | 32 / 40 | Main content gutters in archive/projects to keep wide layouts breathable.@docs/design.archive.html#87-225 @docs/design.projects.html#85-205
| `py-12 md:py-16` | 48 / 64 | Landing hero vertical rhythm for balanced whitespace.@docs/design.home.html#53-72
| `gap-2/3/4/6/8/10` | 8–40 | Chip groups, nav stacks, grids, toolbar controls, and cards maintain consistent gutters.@docs/design.home.html#67-95 @docs/design.archive.html#90-214 @docs/design.projects.html#110-193
| `mb-6/8/12` | 24–48 | Section spacing between hero modules, toolbars, and stat blocks.@docs/design.home.html#54-73 @docs/design.archive.html#90-118

**Patterns**
- Responsive gutters (`px-4 sm:px-6 lg:px-8`) on the landing nav + hero keep layouts centered on any viewport.@docs/design.home.html#41-73
- Cards split content with `border-t` plus `pt-4` footers for action rows.@docs/design.archive.html#162-220
- Modals stack `p-6` header/body/footer segments with `gap-3` button rows for predictable rhythm.@docs/design.archive.html#228-266

## Component Styles

| Component | Files | Structure & styling |
| --- | --- | --- |
| Global shell | All | `flex flex-col min-h-screen bg-background-* font-display` ensures full-height layouts with theme-ready tokens.@docs/design.home.html#40-99 @docs/design.projects.html#52-218 @docs/design.archive.html#47-225
| Top navigation | `home.html` | `flex items-center justify-between max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4` plus CTA link with `bg-primary/10` for subtle prominence.@docs/design.home.html#41-50
| Sidebar navigation | `projects.html`, `archive.html` | `w-64 flex flex-col border-r bg-surface-* p-4` with nav items using `hover:bg-primary/10 hover:text-primary`; active route uses filled icon + tinted background.@docs/design.projects.html#55-82 @docs/design.archive.html#51-84
| Hero search | `home.html` | `relative` form with leading icon (`absolute left-4 top-1/2 -translate-y-1/2`), `pl-12 pr-40 py-4` input, and inline CTA button anchored right.@docs/design.home.html#59-65
| Chips & badges | All | `rounded-full bg-gray-200 dark:bg-gray-700 px-3 py-1.5 text-sm` (suggestions) and semantic pills with `/50` overlays for categories.@docs/design.home.html#67-72 @docs/design.archive.html#158-214
| Stat cards | `projects.html`, `archive.html` | `rounded-xl p-6 border border-border-* bg-surface-* text-2xl/3xl font-bold` for KPI emphasis.@docs/design.projects.html#96-108 @docs/design.archive.html#103-115
| Content cards | `projects.html`, `archive.html` | `group flex flex-col rounded-lg bg-card-* border border-border-* p-6 transition-all hover:-translate-y-1 hover:shadow-lg` plus action rows revealed on hover.@docs/design.projects.html#134-192 @docs/design.archive.html#146-220
| Modal | `archive.html` | `fixed inset-0 bg-black/50` overlay with `max-w-2xl rounded-xl border bg-card-* shadow-2xl`, segmented header/body/footer.@docs/design.archive.html#228-266
| Buttons | All | Primary CTAs: `flex items-center gap-2 h-10 px-4 rounded-lg bg-primary text-white text-sm font-bold hover:bg-primary/90`; secondary actions rely on bordered neutrals with hover tint.@docs/design.projects.html#88-190 @docs/design.home.html#47-64 @docs/design.archive.html#262-265
| Inputs | All | `flex items-center border border-border-* rounded-lg h-12 bg-transparent focus-within:ring-2 focus-within:ring-primary`, icons via leading spans or absolutely positioned Material icons.@docs/design.home.html#59-65 @docs/design.projects.html#113-121 @docs/design.archive.html#118-140

## Shadows & Elevation

| Class | Visual level | Usage |
| --- | --- | --- |
| Border-only (no shadow) | Flat base | Default cards/toolbars keep neutral outlines when idle.@docs/design.projects.html#134-166
| `shadow-sm` | Low elevation | Projects cards before hover for light separation.@docs/design.projects.html#134-176
| `hover:shadow-lg` + `hover:-translate-y-1` | Medium hover lift | Content cards float and feel tactile in both dashboards.@docs/design.projects.html#134-192 @docs/design.archive.html#146-220
| `shadow-2xl` | High elevation | Archive modal shell stands above dimmed scrim for focus.@docs/design.archive.html#228-266

Guideline: combine shadow changes with translation or opacity adjustments to reinforce motion cues while keeping base surfaces crisp.

## Animations & Transitions

| Pattern | Utilities | Context |
| --- | --- | --- |
| Color fade | `transition-colors` | Buttons, nav links, chips, and hero controls soften hover states.@docs/design.home.html#45-72 @docs/design.projects.html#65-170
| Transform lift | `transition-all duration-300 hover:-translate-y-1` | Cards animate position + shadow for tactile interaction.@docs.design.projects.html#134-192 @docs/design.archive.html#146-220
| Opacity reveal | `opacity-0 group-hover:opacity-100 transition-opacity` | Archive card action buttons materialize only on hover to reduce clutter.@docs/design.archive.html#164-220

Durations cluster around 200–300 ms with the default Tailwind easing, which already feels confident and modern; prefer `ease-out` for hover entry and `ease-in` for exit when customizing.

## Border Radius

| Token | Size | Usage |
| --- | --- | --- |
| `rounded` (default) | 8 px | Inputs, nav rows, small icon containers.@docs/design.archive.html#61-140
| `rounded-md` | ~10 px | Inline buttons such as Login and modal close hit areas.@docs/design.home.html#47-64 @docs/design.archive.html#239-265
| `rounded-lg` | 12 px | Cards, primary buttons, icon tiles, hero inputs.@docs/design.projects.html#90-192 @docs/design.home.html#59-95
| `rounded-xl` | 16 px | Feature/KPI cards, modal shells, hero content containers.@docs/design.home.html#73-95 @docs/design.archive.html#103-266
| `rounded-full` | 9999 px | Pills, avatars, icon halos, CTA chips.@docs/design.archive.html#149-214 @docs/design.projects.html#58-161

These sizes map to the Tailwind config radius extensions defined in each file, so new components should reuse the same tokens for consistency.@docs/design.home.html#24-28 @docs/design.projects.html#33-37 @docs/design.archive.html#31-36

## Opacity & Transparency
- Icon halos and chips leverage `bg-primary/10`, `bg-gray-200`, and `dark:bg-gray-700` tints to add emphasis without fighting copy.@docs/design.home.html#67-95 @docs/design.archive.html#149-214
- Modal overlay uses `bg-black/50` to dim content while keeping spatial context visible.@docs/design.archive.html#228-268
- Decorative illustration inside the modal is set to `opacity-20` so text remains primary.@docs/design.archive.html#245-259
- Hover actions rely on `opacity-0 group-hover:opacity-100` to reveal toolbars only when needed, reducing idle noise.@docs/design.archive.html#164-220

## Layout Utilities
- **Flexbox** orchestrates nav bars, sidebars, and card content via `flex`, `flex-col`, `items-center`, `justify-between`, and `gap-*` tokens.@docs/design.home.html#40-99 @docs/design.projects.html#55-200 @docs/design.archive.html#47-223
- **Grid** handles responsive content density using `grid grid-cols-1 sm:grid-cols-3`, `md:grid-cols-2 lg:grid-cols-3`, and `xl:grid-cols-3` patterns.@docs/design.home.html#73-95 @docs/design.projects.html#132-193 @docs/design.archive.html#144-223
- **Sizing constraints** such as `max-w-7xl mx-auto`, `max-w-3xl`, and `max-w-2xl` maintain readability across breakpoints.@docs/design.home.html#41-73 @docs/design.archive.html#87-266
- **Positioning** utilities (`relative`, `absolute`, `fixed inset-0`, `top-1/2 -translate-y-1/2`) align icons, overlay CTAs, and modal scrims precisely.@docs/design.home.html#59-65 @docs/design.archive.html#228-266
- **Responsive prefixes** (`sm:`, `md:`, `lg:`) adjust typography, padding, and layout direction, e.g., `flex-col md:flex-row` toolbars and `hidden sm:inline` chip labels.@docs/design.home.html#41-72 @docs/design.archive.html#118-140

## Border & Outline
- Inputs and cards rely on `border border-border-*` plus directional borders such as `border-t` in card footers to delineate sections.@docs/design.archive.html#118-220 @docs/design.projects.html#113-192
- Focus states use `focus:ring-2 focus:ring-primary focus:border-primary` and, on dark backgrounds, `dark:focus:ring-offset-gray-800` to keep outlines visible.@docs/design.home.html#61-64 @docs/design.archive.html#118-140
- Commented empty states demonstrate `border-2 border-dashed` usage for onboarding or zero-results views; keep that pattern in reserve.@docs/design.projects.html#193-215

## Background Utilities
- Solid backgrounds (`bg-white`, `bg-card-dark`, `bg-background-light/dark`) establish hierarchy between shells, cards, and overlays.@docs/design.archive.html#47-266
- Hero/project cards use inline background images with `bg-cover bg-center` to add contextual photography without extra markup.@docs/design.projects.html#134-176
- Modals adopt `bg-card-light dark:bg-card-dark` to preserve parity between themes.@docs/design.archive.html#228-266

## Common Tailwind Patterns
1. **Primary button**: `flex items-center gap-2 h-10 px-4 rounded-lg bg-primary text-white text-sm font-bold hover:bg-primary/90 transition-colors`.@docs/design.projects.html#88-93
2. **Secondary button**: `border border-border-* text-text-* hover:bg-primary/10 rounded-md px-4 py-2 text-sm font-medium` (modal Close).@docs/design.archive.html#262-265
3. **Input group**: `flex items-center border border-border-* rounded-lg h-12 bg-transparent focus-within:ring-2 focus-within:ring-primary`, often wrapped with icons inside `pl-4` spans.@docs/design.projects.html#113-121 @docs/design.archive.html#118-140
4. **Navigation item**: `flex items-center gap-3 px-3 py-2 rounded text-subtle-* hover:bg-primary/10 hover:text-primary`, with active links using `bg-primary/10 text-primary` and filled icons.@docs/design.projects.html#65-74 @docs/design.archive.html#61-72
5. **Content card**: `group flex flex-col rounded-lg bg-card-* border border-border-* p-6 transition-all duration-300 hover:shadow-lg hover:-translate-y-1` plus hover-only action toolbar.@docs/design.archive.html#146-220 @docs/design.projects.html#134-192
6. **Pill/tag**: `inline-block rounded-full bg-*-100 dark:bg-*-900/50 px-3 py-1 text-xs font-medium text-*-800 dark:text-*-200` for category metadata.@docs/design.archive.html#158-214
7. **Modal overlay**: `fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4` wrapping a rounded, bordered content panel.@docs/design.archive.html#228-266

## Responsive Design
- Mobile-first layout uses single-column grids and stacked toolbars, then expands via `sm:`/`md:`/`lg:` modifiers (`grid-cols-1 sm:grid-cols-3`, `flex-col md:flex-row`).@docs/design.home.html#67-95 @docs/design.archive.html#118-140 @docs/design.projects.html#110-205
- Typography scales fluidly (`text-4xl md:text-5xl lg:text-6xl`) to maintain impact without overwhelming small screens.@docs/design.home.html#55-57
- Visibility toggles such as `hidden sm:inline` keep helper hints available when space allows but hide them on phones to reduce clutter.@docs/design.home.html#67-69

## Accessibility Patterns
- **Focus states**: Inputs and buttons expose `focus:ring-2 focus:ring-primary` plus offsets for dark surfaces, making keyboard navigation obvious.@docs/design.home.html#61-64
- **Semantic elements**: Buttons, nav, inputs, and forms use appropriate HTML tags with descriptive text, easing screen-reader interpretation.@docs/design.home.html#59-65 @docs/design.projects.html#65-190 @docs/design.archive.html#118-265
- **Contrast**: Dark-mode tokens (`text-text-primary-dark`, `border-border-dark`) keep ratios high over rich backgrounds.@docs/design.archive.html#52-220
- **Hover vs. focus parity**: `hover:bg-primary/10` always pairs with focus-visible rings, ensuring color-only cues aren’t the sole indicators.@docs/design.projects.html#65-170 @docs/design.archive.html#61-220

## Example Components

### 1. Primary Button (Create New Project)
```html
<button class="flex min-w-[84px] items-center justify-center gap-2 h-10 px-4 rounded-lg bg-primary text-white text-sm font-bold tracking-[0.015em] hover:bg-primary/90 transition-colors">
  <span class="material-symbols-outlined text-base">add_circle</span>
  <span class="truncate">Create New Project</span>
</button>
```
Source: @docs/design/projects.html#88-93

- Saturated `bg-primary` fill and bold typography convey primary action status.
- Icon + text align via `flex`/`gap-2`, while `truncate` protects long labels.
- Hover tint and tracking emphasize motion + clarity.

### 2. Content Card (Archive Item)
```html
<div class="group flex flex-col rounded-lg bg-card-light dark:bg-card-dark border border-border-light dark:border-border-dark p-6 transition-all hover:shadow-lg hover:-translate-y-1">
  <div class="flex items-center gap-3">
    <div class="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
      <span class="material-symbols-outlined">segment</span>
    </div>
    <div>
      <h3 class="text-base font-bold text-text-primary-light dark:text-text-primary-dark">Article Outline</h3>
      <p class="text-xs text-text-secondary-light dark:text-text-secondary-dark">Outline • Oct 26, 2023</p>
    </div>
  </div>
  <div class="my-4">
    <span class="inline-block rounded-full bg-blue-100 dark:bg-blue-900/50 px-3 py-1 text-xs font-medium text-blue-800 dark:text-blue-200">AI in Education</span>
  </div>
  <p class="text-sm text-text-secondary-light dark:text-text-secondary-dark leading-relaxed flex-grow">…</p>
  <div class="mt-4 flex items-center justify-between border-t border-border-light dark:border-border-dark pt-4">
    <div class="text-xs text-text-secondary-light dark:text-text-secondary-dark">From 3 videos</div>
    <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
      <!-- action buttons -->
    </div>
  </div>
</div>
```
Source: @docs/design/archive.html#146-196

- Icon tiles use tinted backgrounds to distinguish content type.
- Chip + summary block stack before footer actions separated by `border-t`.
- Hover lift/opacity reveal keeps idle state calm.

### 3. Search Input (Landing Hero)
```html
<form class="relative">
  <span class="material-icons-outlined absolute left-4 top-1/2 -translate-y-1/2 text-seminar-sky-light dark:text-seminar-sky-dark">search</span>
  <input class="w-full pl-12 pr-40 py-4 text-base bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-colors placeholder:text-gray-500 dark:placeholder:text-gray-400" placeholder="What do you want to learn about from YouTube videos?" type="search" />
  <button class="absolute right-2 top-1/2 -translate-y-1/2 bg-primary text-white font-semibold px-5 py-2.5 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary dark:focus:ring-offset-gray-800 transition-colors text-sm" type="submit">
    Start Learning
  </button>
</form>
```
Source: @docs/design/home.html#59-65

- Leading icon adds recognition; `pl-12` and `pr-40` balance icon + CTA space.
- Dual focus rings and offset tokens maintain accessibility on mixed backgrounds.
- Inline CTA speeds search-to-action conversions on the hero.

### 4. Sidebar Navigation (Projects)
```html
<nav class="flex flex-col gap-2 p-4">
  <a class="flex items-center gap-3 px-3 py-2 rounded-lg text-subtle-light dark:text-subtle-dark hover:bg-primary/10 hover:text-primary" href="#">
    <span class="material-symbols-outlined">dashboard</span>
    <p class="text-sm font-medium leading-normal">Dashboard</p>
  </a>
  <a class="flex items-center gap-3 px-3 py-2 rounded-lg bg-primary/10 text-primary" href="#">
    <span class="material-symbols-outlined" style="font-variation-settings: 'FILL' 1;">folder</span>
    <p class="text-sm font-medium leading-normal">Projects</p>
  </a>
</nav>
```
Source: @docs/design.projects.html#65-73

- Active link receives filled icon + tinted background; inactive links rely on hover tint.
- `gap-3` and `px-3 py-2` ensure readable spacing even with multiple entries.
- Works in light/dark thanks to paired tokens.

### 5. Detail Modal (Archive)
```html
<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" id="detail-modal">
  <div class="w-full max-w-2xl rounded-xl bg-card-light dark:bg-card-dark border border-border-light dark:border-border-dark shadow-2xl">
    <div class="flex items-start justify-between p-6 border-b border-border-light dark:border-border-dark">
      <div class="flex flex-col gap-2">
        <h2 class="text-xl font-bold text-text-primary-light dark:text-text-primary-dark">Article Outline</h2>
        <div class="flex items-center gap-2">
          <span class="inline-block rounded-full bg-blue-100 dark:bg-blue-900/50 px-3 py-1 text-xs font-medium text-blue-800 dark:text-blue-200">AI in Education</span>
          <span class="text-xs text-text-secondary-light dark:text-text-secondary-dark">Created: Oct 26, 2023</span>
        </div>
      </div>
      <button class="p-2 text-text-secondary-light dark:text-text-secondary-dark rounded-md hover:bg-black/10 dark:hover:bg白/10">
        <span class="material-symbols-outlined">close</span>
      </button>
    </div>
    <div class="p-6 max-h-[60vh] overflow-y-auto">
      <!-- prose content -->
    </div>
    <div class="flex justify-end gap-3 p-6 border-t border-border-light dark:border-border-dark">
      <button class="px-4 py-2 text-sm font-medium rounded-md border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark hover:bg-primary/10">Close</button>
      <button class="px-4 py-2 text-sm font-medium rounded-md bg-primary text-white hover:bg-primary/90">Export</button>
    </div>
  </div>
</div>
```
Source: @docs/design.archive.html#228-266

- Scrim plus elevated panel directs attention without disorienting the user.
- Max-height scroll container prevents content overflow.
- Primary/secondary buttons align with the broader button system.

## Design Guidelines
1. Keep surfaces calm—use neutral backgrounds + generous spacing so AI outputs remain the hero, reserving saturated fills for CTAs and active nav items.@docs/design.home.html#40-99 @docs.design.projects.html#85-193
2. Pair hover translations with shadow ramps for tactile feedback while keeping translations ≤4 px to avoid motion sickness.@docs/design.projects.html#134-192 @docs.design.archive.html#146-220
3. Maintain typography hierarchy: `font-black` headings + muted body copy should stay the primary pattern for workspace readability.@docs/design.archive.html#96-214
4. Honor light/dark parity whenever adding tokens—define both `*light` and `*dark` variants to stay consistent with existing theme logic.@docs/design.archive.html#47-266
5. Document new component variants (buttons, cards, inputs) inside this guide as they ship to prevent drift between design and code.

## Maintenance
1. Update this guide whenever Tailwind config tokens (colors, radii, spacing) change so designers + engineers stay aligned.
2. Re-run component analysis quarterly across `docs/design/*.html` (and production components) to capture new utilities, gradients, or animation patterns.
3. Keep example snippets synced with production code; swap them as soon as variants evolve to prevent misinformation.
4. Pair releases with automated accessibility checks (contrast + keyboard navigation) to ensure new tokens uphold WCAG requirements.
5. Treat this style guide as a required artifact for PRs that introduce visual language—if a PR changes UI tokens, it should update the relevant section here.
