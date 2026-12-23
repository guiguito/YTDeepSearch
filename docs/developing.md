# Developing

You need Node 22, Rust 1.94 or later, CMake (for the speech engine) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). On Debian and Ubuntu, also install `libdbus-1-dev` and `libclang-dev`.

```bash
npm install
npm run setup     # downloads yt-dlp for your system, checks it, and collects licences
npm run app       # starts the app and reloads it as you edit
npm run app:build # installers, in src-tauri/target/release/bundle
```

Run `npm run setup` again after changing dependencies.

On a Mac, `app:build` asks Finder to arrange the disk image window. If that step times out, run it with `CI=true` in front.

## Tests

| Command | What it covers |
| --- | --- |
| `npm run check` | Lint, types and TypeScript unit tests |
| `npm run test:rust` | Database, captions, streaming, cost logging, backups |
| `npm run test:e2e` | Every screen in WebKit and Chromium, with an in-memory backend |
| `npm run app:debug && npm run test:native` | The real app, with only OpenRouter and yt-dlp replaced |

`npm run shots` retakes the pictures in the README, with made-up videos.

`YDS_PICTURE=chart.jpg cargo test --manifest-path src-tauri/Cargo.toml real_tools_see -- --ignored --nocapture` shows a picture to the real Claude Code and Codex.

`EVAL_PROVIDER=claude npm run eval -- research` measures one deep research run: time, tokens, and how many citations hold up. Leave the variable out for OpenRouter. `EVAL_DEEPER=1` then takes the report further, and counts how much of it was left alone.

None of the tests use the network or cost money. `npm run eval` does: it measures how often citations hold up, with live models. After changing the check, `npm run eval -- check` says whether it got better. See [quality.md](quality.md).

The example project for people without a key is `src-tauri/src/example.json`. To make it again with the app itself, run `EXAMPLE=1 npm run eval -- example`. Only use videos that are free to share.

## Debug with an AI agent

`.mcp.json` registers the [Tauri MCP server](https://github.com/hypothesi/mcp-server-tauri). Start the app with `npm run app:mcp`, and an agent such as Claude Code can take screenshots, click, type, run scripts and watch calls between the page and Rust. The bridge listens on 127.0.0.1 only and is never part of a release build.

That server drives the app's window, for development. The one users can switch on, which gives assistants their library, is `src-tauri/src/assistants.rs`. To try it by hand: `npx @modelcontextprotocol/inspector -e YDS_DATA_DIR=/some/folder src-tauri/target/debug/yt-deepsearch mcp`. Without `YDS_DATA_DIR` it opens your own library.

Debug builds also read these variables:

| Variable | Effect |
| --- | --- |
| `YDS_DATA_DIR` | Use another data folder, and keep the key in memory instead of the keychain. Claude, Codex, Vibe and Antigravity are then looked for in its `home` folder, never in yours |
| `YDS_OPENROUTER_KEY`, `YDS_OPENROUTER_URL` | Key and server to use |
| `YDS_YTDLP` | Another yt-dlp executable, which is then never updated |
| `YDS_NOTIFY` | Show notifications in a test run too. macOS only shows them for an app in an Applications folder |
| `YDS_SAVE_DIR`, `YDS_RESTORE_FILE`, `YDS_NOTES_DIR` | Skip the file dialogs |

## How it is built

A static Next.js interface in a [Tauri](https://tauri.app) window. The Rust core owns the network, the key, the files and the database.

| Path | Role |
| --- | --- |
| `app/`, `components/` | Screens |
| `lib/ai/` | Prompts, retrieval, research and its budget |
| `lib/workspace.tsx`, `lib/jobs.tsx` | Work that keeps running while you change screens |
| `lib/backend.ts` | The only file that calls Rust |
| `e2e/` | Interface tests, tests of the real app, and the README's pictures |
| `eval/` | Measures the answers, and makes the example project |
| `src-tauri/src/` | Rust core: `db`, `example`, `notes`, `openrouter`, `cli`, `ytdlp`, `library`, `speech`, `player`, `notify`, `secrets`, `backup`, `trash`, `assistants`, `connect`, `commands` |

The reasons behind it are in [design.md](design.md).

Data lives in the system's app data folder, under `dev.deepsearch.youtube`. The key is in the system keychain.

## Release

The version lives in `package.json` only.

```bash
npm version minor          # or patch, or major: commits and tags
git push --follow-tags
```

The tag runs every test on macOS, Windows and Linux, builds the installers, and drafts a GitHub release with their checksums. Read the draft, try an installer, then publish it.

| File | For |
| --- | --- |
| `mac-apple-silicon.dmg`, `mac-intel.dmg` | macOS 13.3 or later |
| `windows-x64.exe` | Windows 10 or later |
| `linux-x64.AppImage`, `linux-x64.deb` | Linux |

### Signing

Installers are not signed yet, so macOS and Windows warn people who download them. On a Mac, they can still open the app from **System Settings, Privacy & Security, Open Anyway**.

To remove the warning on macOS, join the Apple Developer Program, add the `APPLE_*` values from [Tauri's guide](https://v2.tauri.app/distribute/sign/macos/) as repository secrets, and pass them to the build step of `release.yml`. The yt-dlp files inside the app must be signed too. Windows needs a [code signing certificate](https://v2.tauri.app/distribute/sign/windows/).
