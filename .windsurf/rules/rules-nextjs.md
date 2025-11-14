---
trigger: model_decision
---

# Next.js App Router Rules

- **Server vs Client components**
  - Default to Server Components in `app/**`.
  - Add `"use client"` only when you need interactivity, local state, refs, effects, or browser-only APIs.
  - Never import server-only or Node-only modules in Client Components.

- **Routing & layouts**
  - Keep `app/layout.tsx` minimal and shared between routes.
  - Organize new routes under `app/<segment>/page.tsx` and extract logic to `lib/**`.
  - Co-locate small, route-specific components with the route; move reusable pieces to `components/**`.

- **API route handlers**
  - Place handlers at `app/api/**/route.ts` and use `NextRequest`/`NextResponse`.
  - Return `ApiResponse<T>` from `@/types` with `success`, `data`, and `error` shape.
  - Validate and parse query/body inputs; use sensible defaults.
  - Keep handlers thin; call business logic in `lib/services/**` or `lib/**`.

- **Images**
  - Use `next/image` for thumbnails and avatars.
  - Add new remote hosts to `next.config.ts` `images.remotePatterns` before use.

- **Performance**
  - Avoid heavy work in Client Components; prefer server-side data ops.
  - Stream responses or chunk work where practical.
  - Split large interactive components and avoid unnecessary re-renders.
