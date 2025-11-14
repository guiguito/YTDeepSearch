
# Generate Style Guide

Analyze the provided file or directory of React/TypeScript components to extract all design system information and generate a detailed, comprehensive style guide.

## Instructions

Read and analyze ALL component files in: {{file_or_directory_path}}

Extract and document the following design system elements:

### 1. Overview
- Project design philosophy (Modern, Creative, Bold, Futuristic, Seamless)
- Technology stack (React, TypeScript, Tailwind CSS, shadcn/ui)
- Number of files analyzed
- Brand values and design principles

### 2. Color Palette
Extract ALL colors used in the project:
- **Brand Colors**: Primary (purple #7B2CBF, #9D4EDD), Secondary (cyan #00D9FF, #0096FF), Accent (magenta #FF006E)
- **Functional Colors**: Success, Error, Warning, Info
- **Gradients**: Document all `bg-gradient-*` patterns with exact color stops
- **Color Utilities**: All `bg-*`, `text-*`, `border-*` color classes found
- Create a table showing: Color name, Hex value, Tailwind class, Usage context
- Analyze color combinations and pairings
- Document dark mode variants if present

### 3. Typography System
Extract and analyze ALL typography patterns:
- **Font Sizes**: All `text-*` classes (xs, sm, base, lg, xl, 2xl, 3xl, 4xl, 5xl, 6xl, etc.)
  - Create table: Class, Size (rem), Pixels, Line Height, Usage context
- **Font Weights**: All `font-*` classes (thin, light, normal, medium, semibold, bold, black)
  - Document which weights are used together with which sizes
- **Font Families**: Default system font, monospace, any custom fonts
- **Typography Hierarchy**:
  - H1-H6 patterns with exact classes
  - Body text variations (large, regular, small)
  - Special text (button text, links, labels, captions, code)
- **Text Utilities**: truncate, line-clamp, uppercase, lowercase, etc.
- Analyze how fonts are combined (e.g., "text-2xl font-bold" for headings)

### 4. Spacing System
Extract ALL spacing patterns:
- **Margin classes**: All `m-*`, `mt-*`, `mr-*`, `mb-*`, `ml-*`, `mx-*`, `my-*` patterns
- **Padding classes**: All `p-*`, `pt-*`, `pr-*`, `pb-*`, `pl-*`, `px-*`, `py-*` patterns
- **Gap**: All `gap-*`, `gap-x-*`, `gap-y-*` for flex/grid
- **Space**: All `space-x-*`, `space-y-*` patterns
- Create spacing scale table (0, px, 1-24, etc.) with pixels and usage
- Document common spacing patterns:
  - Component internal spacing (button padding, card padding)
  - Layout spacing (section margins, card gaps)
  - Responsive spacing patterns

### 5. Component Styles
Analyze component architecture and patterns:
- **Component Structure**: Base UI components vs feature components
- **Styling Patterns**: How `cn()` utility is used, `cva()` variants
- **Component Inventory**: List all major components found with:
  - Component name
  - File path
  - Key features (forwardRef, variants, props interface)
  - Main styling classes
- **Variant Systems**: Document all component variants (button: default/destructive/outline/ghost, etc.)
- **Component Composition**: How components are nested and combined
- **State Styles**: hover, focus, active, disabled states for each component type

### 6. Shadows & Elevation
Extract all shadow utilities:
- All `shadow-*` classes (sm, md, lg, xl, 2xl, inner, none)
- Create elevation scale table with:
  - Class name, CSS value, Visual level, Usage context
- Document shadow patterns:
  - Cards: base shadow vs hover shadow
  - Modals/Dialogs: elevation level
  - Buttons: shadow usage
  - Dropdowns/Popovers: floating element shadows
- Analyze transitions with shadows (hover:shadow-lg, etc.)

### 7. Animations & Transitions
Extract ALL animation and transition patterns:
- **Animations**: `animate-*` (spin, pulse, bounce, ping, none)
- **Transitions**: `transition-*` (all, colors, opacity, shadow, transform, none)
- **Durations**: All `duration-*` classes (75, 100, 150, 200, 300, 500, 700, 1000)
- **Timing Functions**: All `ease-*` (linear, in, out, in-out)
- Document specific animation patterns:
  - Loading states (spinners, skeletons)
  - Hover effects (scale, shadow, color changes)
  - Enter/exit animations (fade-in, slide-in)
  - Page transitions
- Create animation guidelines table
- Analyze duration + easing combinations used together

### 8. Border Radius
Extract all border radius utilities:
- All `rounded-*` classes (none, sm, md, lg, xl, 2xl, 3xl, full)
- Create table: Class, Pixels, Usage (buttons, cards, avatars, etc.)
- Document corner-specific radius (rounded-tl, rounded-tr, etc.)
- Analyze radius patterns by component type

### 9. Opacity & Transparency
Extract opacity patterns:
- All `opacity-*` classes (0, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100)
- **Backdrop effects**: `backdrop-blur-*`, `backdrop-opacity-*`
- **Color with opacity**: Classes using `/` syntax (bg-black/50, text-white/80)
- Document usage contexts:
  - Modal overlays
  - Disabled states
  - Loading states
  - Hover interactions
  - Glassmorphism effects

### 10. Layout Utilities
Extract layout patterns:
- **Flexbox**: flex, flex-col, flex-row, items-*, justify-*, flex-wrap, flex-grow, etc.
- **Grid**: grid, grid-cols-*, grid-rows-*, col-span-*, row-span-*, auto-cols-*, etc.
- **Container**: container, max-w-*, min-w-*, w-full, etc.
- **Positioning**: relative, absolute, fixed, sticky, inset-*, top-*, left-*, etc.
- **Display**: block, inline, inline-block, hidden, etc.
- **Responsive breakpoints**: Usage of sm:, md:, lg:, xl:, 2xl: prefixes

### 11. Border & Outline
Extract border patterns:
- **Border Width**: border, border-0, border-2, border-4, border-8
- **Border Style**: border-solid, border-dashed, border-dotted
- **Border Color**: All border color classes
- **Border Sides**: border-t, border-r, border-b, border-l
- **Outline**: outline-*, ring-*, ring-offset-*
- **Divide**: divide-x-*, divide-y-*

### 12. Background Utilities
- **Background Colors**: All bg-* colors
- **Background Gradients**: from-*, via-*, to-* combinations
- **Background Size**: bg-cover, bg-contain, bg-auto
- **Background Position**: bg-center, bg-top, bg-bottom
- **Background Repeat**: bg-repeat, bg-no-repeat

### 13. Common Tailwind Patterns
Document frequently used class combinations:
- Button patterns (all variants)
- Card patterns (all styles)
- Input field patterns
- Navigation item patterns
- Badge/chip patterns
- Modal/dialog patterns
- Toast notification patterns
- Loading state patterns
- Empty state patterns
- Error state patterns

### 14. Responsive Design
Analyze responsive patterns:
- Mobile-first approach usage
- Breakpoint usage frequency (which breakpoints are used most)
- Common responsive patterns:
  - Text sizing (text-sm md:text-base lg:text-lg)
  - Padding/margin scaling
  - Grid columns (grid-cols-1 md:grid-cols-2 lg:grid-cols-3)
  - Display changes (hidden md:block)
  - Layout changes (flex-col md:flex-row)

### 15. Accessibility Patterns
- Focus states (focus:ring-*, focus:outline-*, focus-visible:*)
- Screen reader utilities (sr-only)
- ARIA-related patterns
- Keyboard navigation indicators

### 16. Example Components
Provide 3-5 complete, real component examples from the codebase showing:
- Full component code
- Detailed style breakdown line-by-line
- Explanation of every Tailwind class used
- Why specific design choices were made
- Variants and states demonstrated

Examples should include:
1. A button or primary action component
2. A card or container component
3. A form input component
4. A navigation or menu component
5. A modal or dialog component (if found)

## Output Format

Generate a comprehensive markdown document with:

```markdown
# NovaMuse Style Guide

## Overview
[Detailed overview with design philosophy, tech stack, files analyzed]

## Color Palette
### Brand Colors
[Table with all brand colors]

### Functional Colors
[Table with semantic colors]

### Gradients
[All gradient patterns with CSS and Tailwind classes]

### Color Usage
[Comprehensive breakdown of how colors are used]

## Typography
### Font Scale
[Complete table of all font sizes with rem, px, line-height, usage]

### Font Weights
[Table of all weights with values and usage patterns]

### Typography Hierarchy
[H1-H6, body text, special text patterns]

### Font Pairing Analysis
[How different sizes and weights are combined]

## Spacing System
[Complete spacing documentation with tables and usage guidelines]

## Component Styles
[Comprehensive component inventory and patterns]

## Shadows & Elevation
[Complete shadow scale with elevation guidelines]

## Animations & Transitions
[All animation and transition patterns with timing]

## Border Radius
[Complete radius scale with component usage]

## Opacity & Transparency
[Opacity scale and backdrop effects]

## Layout Utilities
[Flexbox, Grid, Container patterns]

## Border & Outline
[Border patterns and ring utilities]

## Background Utilities
[Background patterns and gradients]

## Common Tailwind Patterns
[Frequently used class combinations]

## Responsive Design
[Mobile-first patterns and breakpoint usage]

## Accessibility
[Focus states and a11y patterns]

## Example Components
### Component 1: Button
[Full code with detailed breakdown]

### Component 2: Card
[Full code with detailed breakdown]

[etc.]

## Design Guidelines
[Best practices and usage recommendations]

## Maintenance
[How to keep this guide updated]
```

## Critical Requirements

1. **Be Exhaustive**: Don't miss ANY design pattern - analyze every className, every cn() call
2. **Show Context**: For each pattern, explain WHERE and WHY it's used
3. **Provide Tables**: Use markdown tables for scales (colors, spacing, typography, etc.)
4. **Real Examples**: Use actual code from the analyzed files, not hypothetical
5. **Visual Descriptions**: Describe what each pattern looks like visually
6. **Combinations**: Show how utilities are combined (e.g., "transition-all duration-300 ease-out")
7. **Responsive Patterns**: Document how styles change across breakpoints
8. **State Variations**: Document hover, focus, active, disabled for interactive elements
9. **Code Quality**: Format all code blocks properly with syntax highlighting
10. **Organization**: Use clear headings, subheadings, and hierarchical structure

## Analysis Tips

- Search for `className=` and `className={` to find all styling
- Search for `cn(` calls to find conditional styling
- Search for `cva(` to find variant systems
- Look for responsive modifiers (sm:, md:, lg:, xl:, 2xl:)
- Look for state modifiers (hover:, focus:, active:, disabled:, group-hover:)
- Extract gradient patterns (from-*, via-*, to-*)
- Identify component composition patterns
- Note custom utilities and arbitrary values ([...])

Output the complete style guide as a markdown document, ready to be saved to `docs/style-guide.md`.
