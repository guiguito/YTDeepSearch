<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="public/logo-dark.svg"><img src="public/logo.svg" alt="" width="140"></picture>

# YT DeepSearch

**The answer is somewhere in 30 videos. Get it in minutes, with the exact second it was said.**

A desktop app that finds the right YouTube videos, reads them for you, and answers with proof.<br>
No account. No server. No subscription. Your library stays on your computer.

[See it](#see-it) | [Everything else](#everything-else) | [Download](#get-started) | [Develop](docs/developing.md)

</div>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/ask-dark.png"><img src="docs/images/ask-light.png" alt="An answer about heat pumps with a timestamped citation after each claim. One citation is amber, with the message: 1 of 6 citations may not hold up."></picture>

## Why it is different

**Every claim has a timestamp.** Click a citation and you land on that second of the video, next to the transcript.

**It checks itself.** A second pass compares each citation with what was actually said. The weak ones turn amber and tell you why. In [our tests](docs/quality.md), 92 to 96% of citations held up, and the check found 95% of the ones we broke on purpose.

**It respects your wallet.** Use your own [OpenRouter](https://openrouter.ai) key and pay what the models cost: in a real run, deep research read 30 videos for 3 cents. Or use the Claude Code, Codex, Vibe or Antigravity you already have.

## See it

### Ask one question, get 30 videos read

Give deep research a question and a budget it can't exceed. It searches, reads, notices what is missing, searches again, and writes a cited report. The report says what it can't tell you, and **Go deeper** looks for exactly that.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/research-dark.png"><img src="docs/images/research-light.png" alt="Deep research in progress: the searches made so far, the videos read, and $0.01 spent of a $0.20 budget."></picture>

### See what nobody says out loud

"As you can see here" is where transcripts stop. When you ask, AI reads the code, charts, slides and quantities on screen, and adds them to the transcript, ready to be searched and cited. You see the price first, and nothing runs by itself.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/screen-dark.png"><img src="docs/images/screen-light.png" alt="A video paused on a bar chart of heating costs. In the transcript beside it, a note marked On screen lists every value of the chart, between two spoken lines."></picture>

### Skip to what matters

Key moments and chapters sit on the timeline, under a curve of what people replay most. Press N for the next moment, or play only those. Press H to highlight the line being said.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/watch-dark.png"><img src="docs/images/watch-light.png" alt="A video playing, with four key moments listed beside it. Below, a timeline with chapters, those moments, and a curve of what people replay most."></picture>

### Turn it into something you can use

Reports, articles, tutorials and posts, with a citation behind each claim. Select a passage and say what to change: only that passage is rewritten, and you see each word that changed.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/documents-dark.png"><img src="docs/images/documents-light.png" alt="A project's documents: the latest report at reading size, then an illustrated post and a tutorial."></picture>

### Know what your answer rests on

Does one channel dominate? Are the videos too old? Which ones were never cited? Each project has an overview that tells you, free and offline.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.png"><img src="docs/images/overview-light.png" alt="The overview of a project: a remark that 1 video is never cited, totals, a timeline of when the videos were published, and a table with the views, words and citations of each."></picture>

### Know what every answer cost

By day, feature, model and project, as billed. Every call is logged and exports to CSV.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/usage-dark.png"><img src="docs/images/usage-light.png" alt="The usage screen: total cost, a chart of cost per day, and the split by feature, model and project."></picture>

<sub>Real screens, shown with made-up videos and figures.</sub>

## Everything else

**Find and collect**
- Paste a topic, a video, a playlist or a whole channel. Narrow results by length and date.
- **Send from YouTube** with a bookmark in your browser.
- **Follow** channels and topics, and get a brief on what is new and which minutes to watch.
- No captions? **Whisper** transcribes the video on your computer. It also replaces captions that YouTube got wrong.

**Ask and write**
- **Ask your whole library** at once. Searching for exact words is free and works offline.
- **⌘K finds anything** (Ctrl K on Windows and Linux): a project, a document, or the second something was said.
- **Pick your model.** Mistral 5 Flash, DeepSeek V4.1 Flash and FLUX 3 Klein are recommended, and any other OpenRouter text or image model works.

**Take it with you**
- Save to your Obsidian vault, paste into Notion or Google Docs, share one web page, or export Word, PDF and Markdown. Citations stay links to that second.
- **Give Claude your library.** Connect Claude Code or Claude Desktop with one click, or anything else that speaks MCP. It searches your transcripts and cites the second. No OpenRouter key needed.

**Nothing is lost by accident**
- Deletions can be undone for 30 days, and the app backs itself up every day you use it.
- Videos go on where you left them, and a notification says when long work is done.

## What leaves your computer

| | |
| --- | --- |
| **Stays with you** | Projects, transcripts, notes, documents, costs. Your key is in the system keychain. |
| **Goes to OpenRouter** | Only when you use AI: your request, the video details and transcripts it needs, pictures from a video when you have its screen read, and the profile and style you wrote in Settings, if any. |
| **Goes to Claude Code, Codex, Vibe or Antigravity** | Nothing, unless you choose one to run AI. Then the same as above, to the company behind it instead of OpenRouter. |
| **Goes to your AI assistant** | Nothing, unless you allow it in Settings. Then whatever it reads from your library goes to the company behind it. |
| **Goes to YouTube** | Searches, captions and playback. |
| **Downloaded from GitHub** | New versions of yt-dlp, which reads YouTube. The app looks once a day, and when a search or transcript fails. |
| **Downloaded on request** | The speech model from Hugging Face. |

## Get started

**[Download the latest version](https://github.com/guiguito/YTDeepSearch/releases/latest)**, then pick the file for your computer:

| Your computer | File ending in |
| --- | --- |
| Mac with Apple silicon, macOS 13.3 or later | `mac-apple-silicon.dmg` |
| Mac with an Intel processor, macOS 13.3 or later | `mac-intel.dmg` |
| Windows 10 or later | `windows-x64.exe` |
| Ubuntu 22.04 or later, Debian 12 or later | `linux-x64.deb` |
| Another recent Linux | `linux-x64.AppImage` |

The app is not signed yet, so your computer warns you the first time:

- **On a Mac,** open the app once and close the warning. Then go to **System Settings, Privacy & Security** and choose **Open Anyway**.
- **On Windows,** choose **More info**, then **Run anyway**.
- **On Linux,** the AppImage must be allowed to run first: `chmod +x YT-DeepSearch-*.AppImage`.

Open the app and look around the example project, made from three NASA videos. It needs no key. Then paste an [OpenRouter key](https://openrouter.ai/keys) and ask something of your own. Searching, watching and transcripts work without one.

It is used and tested on Macs with Apple silicon. On Windows and Linux it passes the same automated tests, but has not had real use there yet. If something is wrong, [tell us](https://github.com/guiguito/YTDeepSearch/issues).

If searches or captions stop working, YouTube has probably changed something. The app gets a corrected yt-dlp by itself as soon as there is one.

### Using a plan you have

Claude Code, Codex, Vibe and Antigravity can run AI instead of OpenRouter. No key needed, except for illustrations. Vibe and Antigravity can't read what is on screen.

Install the tool and sign in to it yourself, then choose it in **Settings, AI**. The app runs its command on your computer, with the tool's own abilities switched off, and never sees your credentials.

You do this with your own account and at your own risk. These companies have rules about using a personal plan through other software, and they change. Check that yours allows it: [Anthropic](https://code.claude.com/docs/en/legal-and-compliance), [OpenAI](https://openai.com/policies/terms-of-use/), [Mistral AI](https://legal.mistral.ai/terms), [Google](https://antigravity.google/terms). Google can suspend your access to Antigravity if it sees this use as a “raw model proxy”. An API key set up in the tool works too.

## Contribute

To build it yourself, you need Node 22, Rust 1.94 or later, CMake, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
npm run setup       # downloads yt-dlp, collects licences
npm run app:build   # the installer is in src-tauri/target/release/bundle
```

[Developing](docs/developing.md) covers setup, tests, debugging and releases. [Design](docs/design.md) explains how it is built and why.

## Licence

[MIT](LICENSE). Free to use, change and share, at your own risk and without any warranty.

<sub>Not affiliated with YouTube, Google, OpenRouter, Anthropic, OpenAI or Mistral AI. Their names and logos are theirs. The licences of the open source software inside are listed in Settings, under About.</sub>
