# Design

How the app is built, and why. To work on it, see [developing.md](developing.md).

## Why
YouTube blocks caption requests from datacentre IPs. On the user's own machine they
work, so this is a desktop app. Being local, it needs no accounts, hosted database or rate limits.

## Goals
- Search, curate, chat, write and illustrate from YouTube videos, with no account.
- One thing to configure: an OpenRouter key, or a command-line tool the user already has. Any OpenRouter text or image model.
- Every AI call's real cost is logged, charted and exportable.
- Saved work and cached transcripts are readable offline.

Non-goals: sync, multi-user, video download, mobile.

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
                                      |--------> openrouter.ai
                                      `--------> claude, codex, vibe or agy, if chosen
```
- Prompts, citations and content types stay in TypeScript (`lib/ai`).
- Rust owns network, secrets, files, processes and usage logging. A call cannot be made
  without being logged, because one function does both.
- `lib/backend.ts` is the only file that calls `invoke`.

### Rust modules
`db` (schema, queries), `openrouter` (stream, image, models, key), `cli` (text from Claude Code, Codex, Vibe or Antigravity), `ytdlp` (search, video,
transcript, lists, update), `library` (passages, highlights, follows), `speech` (Whisper),
`player` (loopback pages: one plays videos, one holds the bookmark), `links` (what that bookmark sends), `notes` (the user's notes folder),
`example` (the project shown before there is a key), `assistants` (the MCP server for AI assistants),
`connect` (sets it up in Claude), `backup`, `trash` (what was deleted lately), `secrets`, `commands` (thin wrappers).

### Data
`settings`, `projects`, `messages`, `contents`, `content_versions`, `images`,
`transcripts`, `searches`, `usage`, plus passages, highlights, follows, how far each video was watched, what assistants did and what was deleted lately. Usage rows outlive the project they belong to.

### Security
- The key is write-only from the UI: it can be set, tested and removed, never read back.
- Strict CSP. Markdown never renders raw HTML. External links open in the browser.
- File writes only through a native dialog opened by Rust: a save dialog, or once the notes folder.
  Notes never overwrite a file the user changed.
- Exported web pages hold no scripts and load nothing.
- Any web page can call `yt-deepsearch://`. Only `open` exists, only a YouTube video, playlist or channel gets through,
  with its address rebuilt from its parts, and all it does is open.
- yt-dlp gets an argument list (no shell), validated video ids and `--ignore-config`.
- yt-dlp is pinned at build time. Later versions are checked against the release's SHA-256 and tried before use.
- AI assistants start the same program with `mcp` behind it and talk over its input and output: no port, no token, and the
  app need not run. Nothing works until switched on in Settings, which is read at every call. Reading and adding are
  separate. No tool deletes, changes what exists, spends, or reaches the key. YouTube lookups are capped at 60 an hour,
  and the last 200 calls are listed for the user.
- Claude Code, Codex, Vibe and Antigravity run in an empty folder, one process per request, because transcripts are the words of
  strangers. Claude Code gets no tools at all. Codex gets no shell and no way to read files, with the same settings it
  uses itself for untrusted text; if a version does not know the settings for the shell, it is not run. Vibe still shows
  its tools to the model but refuses every use, and the first try ends the run. Antigravity gets an agent of our own with
  no tools, and rules that deny every one. It saves each conversation in the user's history, so ours is removed after
  each run. `cargo test real_tools -- --ignored`
  checks this with the real tools, on the plan of whoever runs it.
- Connecting Claude Code runs its own `claude mcp add`. Claude Desktop has no such command, so its settings file is
  changed: only our entry, in one step, and not at all if the file cannot be read.
- Restoring a backup never changes what assistants are allowed to do.
- Transcripts can hold instructions meant for an assistant. It is told to treat them as material, and can do little harm if it does not.
- The MCP bridge and test overrides are compiled into debug builds only.

## Decisions worth knowing
- A claim's citation names a source and a second. Another AI pass compares each one with the
  transcript, and only marks it: the answer is never rewritten silently.
- Deep research prices each call at its worst before making it, so a budget is a ceiling.
- Going deeper sends the whole report back with notes on new videos, and asks to leave alone every sentence that still
  stands, so that what changed can be shown. Old sources keep their numbers, because earlier versions use them too.
- What a video shows is read only when the user asks, after the price is shown, and never by itself. It fetches a 144p
  video without sound, keeps the last picture before each change, and shows the model numbered contact sheets. Only the
  pictures it picks (at most 40) are read in 720p. When next to nothing is said, a 360p picture every four seconds is read
  instead (at most 200), because captions there come and go. The web view takes the pictures, so no ffmpeg is shipped.
- What was read becomes lines of the transcript, marked `shown`. Search, answers, citation checks and assistants need to
  know nothing about it. New captions replace the words and leave these lines.
- The bookmark is a link, not a browser extension: nothing to publish or keep up to date, and it works in any browser
  that runs bookmarks on YouTube's pages. Tested in Chromium.
- Videos play from a page served on 127.0.0.1, because YouTube refuses to play in a page
  without a web address.
- Documents are what people come for. They are shown as readable pages, never as rows in a side column, and a
  project opens on them once it has any. An open document has the page to itself.
- Changing a passage sends the document and the transcript around it, and gets only the passage back. The app puts
  it in place by line number, so nothing else can move. Every rewrite is a new version, shown against the last one.
- Work belongs to a project, not to the screen: answers and documents go on while another project is open.
- yt-dlp updates itself once a day, and when it fails in a way that is not the video's or the network's fault. Then the
  request waits for the new version and is tried again. Failures look for one at most once an hour. Old copies are
  removed at the next start, because one may still be running.
- Deleting asks nothing and can be undone. The rows move to `trash` as they are, so no other query has to know about
  them. Images stay on disk until they leave it, after 30 days.
- One automatic backup per day of use, seven kept, plus one before each restore. They are on the same disk, so they
  guard against mistakes and damage, not against losing the computer.
- A tool's work counts in the user's plan, so it is logged with its tokens and no cost, and deep research is limited by
  videos instead of money. Codex and Vibe only give the finished answer; the others stream it. Antigravity silently cuts long messages at about
  200,000 characters, so anything long goes into its agent file instead.
- Cyan always means a point in a video. Violet is for actions, amber for warnings.

## Recommended models
Text: `mistralai/mistral-5-flash` (default), `deepseek/deepseek-v4.1-flash-1214`.
Image: `black-forest-labs/flux-3-image-klein`.

## Known limits
- Windows and Linux are set up in CI, but the app has not been run on either yet.
- Notarising for other Macs needs Apple credentials.
- YouTube can change at any time. Until yt-dlp has a fix, searches and captions fail.
