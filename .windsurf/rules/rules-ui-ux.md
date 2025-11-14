---
trigger: model_decision
---

# UI, Styling, and shadcn/ui Rules

- **Design system**
  - Use shadcn/ui primitives from `@/components/ui/*` first before introducing new primitives.
  - Compose feature components from primitives under `components/**`.

- **Tailwind CSS v4**
  - Prefer Tailwind utility classes; avoid custom CSS unless necessary.
  - Keep global styles in `app/globals.css` minimal.
  - Use the `cn` helper (`@/lib/utils`) for class merging.

- **Components**
  - Name React component files with PascalCase (e.g., `SearchResultCard.tsx`).
  - Keep components small and single-purpose; extract subcomponents/helpers when they grow.
  - Prefer named exports for shared UI components.

- **Icons**
  - Use `lucide-react` icons for consistency. Keep sizes consistent via props.

- **Markdown**
  - Render markdown with `react-markdown` and `remark-gfm`.
  - Do not use `dangerouslySetInnerHTML` for user-visible content.
