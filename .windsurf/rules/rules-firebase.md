---
trigger: model_decision
---

# Firebase Rules (Client SDK + Admin)

- **Initialization**
  - Use `lib/firebase/config.ts` helpers: `getFirebaseApp`, `getFirebaseAuth`, `getFirebaseFirestore`.
  - Client-side config reads `NEXT_PUBLIC_*` env vars only. Do not embed secrets in client code.

- **Auth**
  - Use `lib/firebase/auth.ts` for Google and email/password auth flows.
  - Use `getIdToken()` when an authenticated API call is required; send tokens only to server routes you own.

- **Firestore**
  - Use the provided Firestore instance from `getFirebaseFirestore()`; avoid ad-hoc initialization.
  - During local development, set `FIRESTORE_EMULATOR_HOST` to use the emulator (server-only as configured).

- **Admin SDK**
  - Use `firebase-admin` only in server contexts (e.g., `app/api/**/route.ts` or `lib/firebase/admin.ts`).
  - Never import `firebase-admin` into Client Components.

- **Environments**
  - For Firebase App Hosting, respect `NEXT_PUBLIC_FIREBASE_APP_HOSTING` behavior in `config.ts`.
  - Keep `.env.local` out of version control and document required variables in `.env.local.example`.
