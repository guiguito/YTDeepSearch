# Local-first desktop app: design and plan

Status: approved 2026-12-22. Replaces the Next.js + Firebase web app.

## Why
YouTube blocks caption requests from datacentre IPs. On the user's own machine they
work. Once the app is local, accounts, a hosted database and rate limits serve no purpose.

## Goals
- Search, curate, chat, write and illustrate from YouTube videos, with no account.
- One thing to configure: an OpenRouter key. Any OpenRouter text or image model.
- Every AI call's real cost is logged, charted and exportable.
- Saved work and cached transcripts are readable offline.

Non-goals: sync, multi-user, Firebase import, video download, mobile.

## Approaches considered
1. **Tauri 2, Rust core, static Next UI (chosen).** Keeps the React code. The key, the
   database and child processes stay out of the webview.
2. Tauri + Node sidecar running the old API routes. Less rewriting, but ships a second
   runtime and a local HTTP server to secure.
3. Electrobun/Electron. All TypeScript, but younger tooling or a bundled Chromium.

## Measured facts
| Fact | Consequence |
| --- | --- |
| Original caption tracks download; machine-translated ones return HTTP 429 | Pick the original track, never a translation |
| yt-dlp starts in 0.4 s as a folder, 2.7 s as a single file | Ship the folder build as a resource |
| Captions and search work with no JavaScript runtime | Do not ship Deno |
| OpenRouter's last stream chunk carries `usage.cost` | Log real cost, never estimate |

## Architecture
```
Next static UI --invoke/Channel--> Rust core --> SQLite + image files (app data dir)
                                      |--------> OS keychain (OpenRouter key)
                                      |--------> yt-dlp (bundled, self-updating copy)
                                      `--------> openrouter.ai
```
- Prompts, citations and content types stay in TypeScript (`lib/ai`).
- Rust owns network, secrets, files, processes and usage logging. A call cannot be made
  without being logged, because one function does both.
- `lib/backend.ts` is the only file that calls `invoke`.

### Rust modules
`db` (schema, queries) · `openrouter` (stream, image, models, key) · `ytdlp` (search,
video, transcript, update) · `secrets` · `backup` · `commands` (thin wrappers).

### Data
`settings`, `projects`, `messages`, `contents`, `content_versions`, `images`,
`transcripts`, `searches`, `usage`. Usage rows outlive the project they belong to.

### Security
- The key is write-only from the UI: it can be set, tested and removed, never read back.
- Strict CSP. Markdown never renders raw HTML. External links open in the browser.
- File writes only through a native save dialog opened by Rust.
- yt-dlp gets an argument list (no shell), validated video ids and `--ignore-config`.
- yt-dlp downloads are pinned at build time and checked against the release's SHA-256.
- The MCP bridge and test overrides are compiled into debug builds only.

## UX map
| Before | After |
| --- | --- |
| Google sign-in, auth modal, user menu | Removed |
| Env vars for keys and models | First-run setup, then Settings |
| Header + breadcrumbs, five equal tabs | Sidebar (Home, Projects, Library, Usage, Settings); workspace steps Sources, Chat, Write |
| Insights tab | Compact summary inside Sources |
| "Content Created" tab and Archive | One Library, filterable by project |
| Manual Save on generated content | Saved automatically, with version history |
| Three export buttons, hover-only share menu | One Export menu |
| Hard-coded slate/blue/yellow classes, emoji icons | Tokens derived from the logo, one icon set |
| No cost visibility | Usage page, per-answer cost, monthly budget alert |

Shortcuts: Cmd/Ctrl+K search, Cmd/Ctrl+N new search, Cmd/Ctrl+1-4 sections, Cmd/Ctrl+, settings.

### Recommended models
Text: `mistralai/mistral-5-flash` (default), `deepseek/deepseek-v4.1-flash-1214`.
Image: `black-forest-labs/flux-3-image-klein`.

## Testing
- Rust unit tests: database, caption parsing, track choice, SSE parsing, cost logging against a mock server.
- Vitest: prompts, citations, JSON salvage, exports, formatting.
- Playwright: every user flow in the UI against an in-memory backend.
- Native end-to-end: the real app driven over the MCP bridge with a mock OpenRouter and a fake yt-dlp.
- Live smoke test, by hand only: real YouTube and OpenRouter. Total spend cap 2 USD.

## Plan
1. Scaffold Tauri, fetch yt-dlp, remove Firebase/Genkit/API routes.
2. Rust core with tests.
3. `lib/backend.ts` and `lib/ai` port with tests.
4. Design tokens, shell, setup, settings.
5. Home, workspace, library, usage.
6. Playwright suite, native suite, MCP config.
7. Live test, visual review in both themes, release build, CI for three platforms, docs.

## Known limits
- Windows and Linux are built in CI but untested by hand until a machine is available.
- Notarising for other Macs needs Apple credentials.
- YouTube can change at any time; updating yt-dlp from Settings is the remedy.
