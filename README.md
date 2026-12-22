<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="public/logo-dark.svg"><img src="public/logo.svg" alt="" width="140"></picture>

# YouTube Deep Search

**The answer is somewhere in 30 videos. Get it in minutes, with the exact second it was said.**

A desktop app that finds the right YouTube videos, reads them for you, and answers with proof.<br>
No account. No server. No subscription. Your library stays on your computer.

[See it](#see-it) | [Get started](#get-started) | [Develop](#develop)

</div>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/ask-dark.png"><img src="docs/images/ask-light.png" alt="An answer about heat pumps with a timestamped citation after each claim. One citation is amber, with the message: 1 of 6 citations may not hold up."></picture>

## Why it is different

**Every claim has a timestamp.** Click a citation and you land on that second of the video, next to the transcript.

**It checks itself.** A second pass compares each citation with what was actually said. The weak ones turn amber and tell you why.

**It respects your wallet.** You bring your own [OpenRouter](https://openrouter.ai) key and pay what the models cost. In a real run, deep research read 30 videos for 3 cents.

## See it

### Ask one question, get 30 videos read

Give deep research a question and a budget. It searches, reads, notices what is missing, searches again, and writes a cited report. It prices each call at its worst before making it, so it stops before it would go over.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/research-dark.png"><img src="docs/images/research-light.png" alt="Deep research in progress: the searches made so far, the videos read, and $0.0090 spent of a $0.20 budget."></picture>

### Skip to what matters

Key moments sit on the timeline. Tick one box and the video plays only those. The transcript follows along, and any line can become a highlight with your note.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/watch-dark.png"><img src="docs/images/watch-light.png" alt="A video playing beside its transcript, with four key moments marked on the timeline and the option to play only those."></picture>

### Know what every answer cost

By day, feature, model and project, as billed. Every call is logged and exports to CSV.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/usage-dark.png"><img src="docs/images/usage-light.png" alt="The usage screen: total cost, a chart of cost per day, and the split by feature, model and project."></picture>

<sub>Real screens, shown with made-up videos and figures.</sub>

## And also

- **Ask your whole library.** One search across every transcript you have saved. Exact words are free and work offline.
- **Follow channels and topics.** Get a brief on what is new, what contradicts what you already have, and which minutes to watch.
- **Write from your sources.** Reports, articles and posts with citations, versions and illustrations. Export to Markdown, Word or PDF.
- **Paste almost anything.** A topic, a video, a playlist or a whole channel.
- **No captions? No problem.** Whisper transcribes the video on your computer.
- **Pick your model.** Mistral 5 Flash, DeepSeek V4.1 Flash and FLUX 3 Klein are recommended. Any other OpenRouter text or image model works.

## What leaves your computer

| | |
| --- | --- |
| **Stays with you** | Projects, transcripts, notes, documents, costs. Your key is in the system keychain. |
| **Goes to OpenRouter** | Only when you use AI: your request, the video details and transcripts it needs, and the profile and style you wrote in Settings, if any. |
| **Goes to YouTube** | Searches, captions and playback. |
| **Downloaded on request** | The speech model from Hugging Face, and yt-dlp updates from GitHub. |

## Get started

There is no public download yet, so build it once. You need Node 22, Rust 1.88 or later, CMake, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
npm run ytdlp
npm run app:build   # the installer is in src-tauri/target/release/bundle
```

Open the app, paste an [OpenRouter key](https://openrouter.ai/keys), and ask something. Searching, watching and transcripts work without a key.

It is used and tested on macOS with Apple silicon. The code targets Windows and Linux too, but neither has been tried yet.

## Develop

Set up as in [Get started](#get-started). On Debian and Ubuntu, also install `libdbus-1-dev` and `libclang-dev`. Then `npm run app` starts the app and reloads it as you edit.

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
