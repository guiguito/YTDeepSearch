---
trigger: model_decision
---

# API and Services Rules

- **Response contract**
  - Return `ApiResponse<T>` from `@/types` with fields: `success`, optional `data`, and optional `error { message, code }`.
  - Use `400` for invalid input, `500` for unexpected errors; include a stable `error.code` string.

- **Handlers**
  - Implement in `app/api/**/route.ts` using `NextRequest`/`NextResponse`.
  - Parse and validate inputs (use `zod` where appropriate).
  - Keep handlers minimal and delegate logic to `lib/services/**` or `lib/**`.

- **Services**
  - Place third-party and domain logic in `lib/services/*` (e.g., YouTube, transcripts).
  - Do not access secrets from client code; load server-only env vars in server contexts.
  - Centralize repeated concerns (parsing, pagination, error mapping) in service helpers.

- **Errors & logging**
  - Log with context (module and operation). Do not leak secrets in messages.
  - Map known failure modes to explicit `error.code` values.

- **Performance**
  - Prefer streaming or incremental work for long-running operations.
  - Cache or debounce upstream requests as needed; avoid duplicate fetches.
