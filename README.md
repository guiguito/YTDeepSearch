<picture><source media="(prefers-color-scheme: dark)" srcset="public/logo-dark.svg"><img src="public/logo.svg" alt="" width="120"></picture>

# YouTube Deep Search

A desktop app for learning from YouTube. Search a topic, let AI pick the best videos, then question them and write from what they say. Every answer links to the moment in the video it comes from. Videos play inside the app, beside a transcript that follows along.

Everything stays on your computer. There is no account and no server. AI runs through [OpenRouter](https://openrouter.ai) with your own key, and the app logs what each call cost.

## What it does

- **Sources**: AI plans the searches and picks videos, or you choose. Links to videos, playlists and channels work too. Captions are read in the spoken language and saved for offline use.
- **Chat**: answers cite the source and the second. Click a citation to open the transcript there.
- **Claim check**: every citation is compared with its transcript, and the weak ones are marked. Can be switched off in Settings.
- **Ask**: one search over every transcript you have saved. Exact words are free and offline; AI answers cite across projects.
- **Deep research**: a question and a budget. AI searches, reads up to 30 videos, looks for gaps, searches again and writes a cited report. Each call is priced at its worst before it is made, so the budget holds.
- **Following**: channels and topics are checked for new videos while the app is open. A brief says what is new, what contradicts what you have, and which minutes to watch.
- **Watching**: key moments on a timeline, with a mode that plays only those. Mark lines of the transcript, add notes, and write from them.
- **No captions?** Whisper writes them on your computer. The speech model is downloaded once (190 MB) and checked.
- **Write**: reports, articles and posts, with revisions, version history and illustrations. Exports to Markdown, Word and PDF.
- **Usage**: real cost by day, model, feature and project, a log of every call, CSV export and an optional monthly budget warning.
- **Settings**: any OpenRouter text or image model, your profile and style, theme, backup and restore.

## Develop

You need Node 22, Rust 1.88 or later, CMake (for the speech engine), and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system. On Debian and Ubuntu, also install `libdbus-1-dev`.

```bash
npm install
npm run ytdlp     # downloads yt-dlp for your system and checks it
npm run app       # starts the app
npm run app:build # installers, in src-tauri/target/release/bundle
```

### Tests

| Command | What it covers |
| --- | --- |
| `npm run check` | Lint, types and TypeScript unit tests |
| `npm run test:rust` | Database, captions, streaming, cost logging, backups |
| `npm run test:e2e` | Every screen in WebKit and Chromium, with an in-memory backend |
| `npm run app:debug && npm run test:native` | The real app, with only OpenRouter and yt-dlp replaced |

None of them use the network or cost money.

### Debug with an AI agent

`.mcp.json` registers the [Tauri MCP server](https://github.com/hypothesi/mcp-server-tauri). Start the app with `npm run app:mcp`, and an agent such as Claude Code can take screenshots, click, type, run scripts and watch calls between the page and Rust. The bridge listens on 127.0.0.1 only and is never part of a release build.

Debug builds also read these variables:

| Variable | Effect |
| --- | --- |
| `YDS_DATA_DIR` | Use another data folder, and keep the key in memory instead of the keychain |
| `YDS_OPENROUTER_KEY`, `YDS_OPENROUTER_URL` | Key and server to use |
| `YDS_YTDLP` | Another yt-dlp executable |
| `YDS_SAVE_DIR`, `YDS_RESTORE_FILE` | Skip the file dialogs |

## How it is built

A static Next.js interface in a [Tauri](https://tauri.app) window. The Rust core owns the network, the key, the files and the database.

| Path | Role |
| --- | --- |
| `app/`, `components/` | Screens |
| `lib/ai/` | Prompts, retrieval, research and its budget |
| `lib/workspace.tsx`, `lib/jobs.tsx` | Work that keeps running while you change screens |
| `lib/backend.ts` | The only file that calls Rust |
| `src-tauri/src/` | Rust core: `db`, `openrouter`, `ytdlp`, `library`, `speech`, `player`, `secrets`, `backup`, `commands` |

The design and the reasons behind it are in [docs/superpowers/specs](docs/superpowers/specs/2026-12-22-local-first-tauri-design.md). Other files in `docs/` describe the former web app.

Data lives in the system's app data folder, under `dev.deepsearch.youtube`. The key is in the system keychain.

## If YouTube stops working

YouTube changes often. Use **Settings, YouTube reader, Check for update** to get the latest yt-dlp.

## Release

CI builds macOS, Windows and Linux installers for every pull request and tag. They are not signed. To open on other Macs without a warning, the app must be signed and notarised: see [Tauri's guide](https://v2.tauri.app/distribute/sign/macos/). The bundled yt-dlp files must be signed too.
