---
trigger: always_on
---

# Global Rules for YoutubeDeepSearchWarpSonnet45

- **Project identity**
  - Next.js 15 with the App Router in `app/`
  - React 19, TypeScript (strict), Tailwind CSS v4
  - UI built with shadcn/ui and `lucide-react` icons
  - Firebase (client SDK for Auth + Firestore) via `lib/firebase/*`
  - Markdown rendering with `react-markdown` + `remark-gfm`

- **TypeScript & code style**
  - Use TypeScript everywhere. Avoid `any`; prefer explicit types and interfaces.
  - Prefer small, single-purpose functions with early returns.
  - Name React component files in PascalCase (e.g., `SearchResultCard.tsx`).
  - Use named exports for utilities and helpers; Next.js page/layout files may use default exports.
  - Keep files organized by feature (see `components/*`, `app/*`, `lib/*`, `hooks/*`).
  - Run `npm run check` (lint + typecheck) before committing significant changes.

- **Next.js App Router**
  - Default to Server Components. Add `"use client"` only when interactivity/state or browser-only APIs are required.
  - Place API handlers under `app/api/**/route.ts`. Use `NextRequest`/`NextResponse`.
  - Do not import Node-only modules in Client Components.
  - When adding remote images, update `next.config.ts` `images.remotePatterns` accordingly.
  - Keep route modules lean; extract logic into `lib/*` where possible.

- **UI & styling**
  - Use shadcn/ui from `@/components/ui/*` and Tailwind utility classes for layout.
  - Use the shared `cn` helper from `@/lib/utils` to merge class names.
  - Keep styles in JSX via Tailwind; only add global CSS to `app/globals.css` when necessary.
  - Use `lucide-react` icons for consistency.

- **Firebase usage**
  - Initialize Firebase via `lib/firebase/config.ts` helpers (`getFirebaseApp`, `getFirebaseAuth`, `getFirebaseFirestore`).
  - Use `lib/firebase/auth.ts` for auth flows (Google, email/password, sign out, ID token retrieval).
  - Client-side config must use `NEXT_PUBLIC_*` env vars. Do not expose secrets in client code.
  - Use the Firestore emulator when `FIRESTORE_EMULATOR_HOST` is set (server-side only per helper logic).
  - If `firebase-admin` is needed, use it only in server contexts (e.g., `app/api/**/route.ts`) and never in client code.

- **Data & validation**
  - Validate inputs with `zod` where applicable (request payloads, forms).
  - For markdown content, use `react-markdown` with `remark-gfm`; avoid `dangerouslySetInnerHTML`.

- **Performance & UX**
  - Prefer streaming/async responses in APIs when beneficial.
  - Avoid unnecessary re-renders; split large client components.
  - Use `next/image` for remote thumbnails; set `sizes`/`fill` properly.

- **Security & secrets**
  - Never commit real secrets. Use `.env.local` and `NEXT_PUBLIC_*` only for safe, client-readable values.
  - Keep server-only secrets out of client bundles and restrict usage to API routes.

- **Project conventions**
  - Keep feature folders cohesive (components, hooks, lib, api routes).
  - Reuse UI primitives from `components/ui` and higher-level shared components in `components/*`.
  - Prefer pure helpers in `lib/*` and avoid side effects there.
