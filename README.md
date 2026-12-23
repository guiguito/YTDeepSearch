<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="public/logo-dark.svg"><img src="public/logo.svg" alt="" width="140"></picture>

# YT DeepSearch

**The answer is somewhere in 30 videos. Get it in minutes, with the exact second it was said.**

A desktop app that finds the right YouTube videos, reads them for you, and answers with proof.<br>
No account. No server. No subscription. Your library stays on your computer.

[See it](#see-it) | [Get started](#get-started) | [Develop](docs/developing.md)

</div>

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/ask-dark.png"><img src="docs/images/ask-light.png" alt="An answer about heat pumps with a timestamped citation after each claim. One citation is amber, with the message: 1 of 6 citations may not hold up."></picture>

## Why it is different

**Every claim has a timestamp.** Click a citation and you land on that second of the video, next to the transcript.

**It checks itself.** A second pass compares each citation with what was actually said. The weak ones turn amber and tell you why. In [our tests](docs/quality.md), 92 to 96% of citations held up, and the check found 95% of the ones we broke on purpose.

**It respects your wallet.** You bring your own [OpenRouter](https://openrouter.ai) key and pay what the models cost. In a real run, deep research read 30 videos for 3 cents. Or use Claude Code, Codex, Vibe or Antigravity, if you already have one.

## See it

### Ask one question, get 30 videos read

Give deep research a question and a budget. It searches, reads, notices what is missing, searches again, and writes a cited report. It prices each call at its worst before making it, so it stops before it would go over.

Every report ends with what it can't tell you. **Go deeper** looks for videos on exactly that, or on what you ask, and updates the report. You see each change, and can undo them.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/research-dark.png"><img src="docs/images/research-light.png" alt="Deep research in progress: the searches made so far, the videos read, and $0.01 spent of a $0.20 budget."></picture>

### Skip to what matters

Key moments and chapters sit beside the video and on its timeline, under a curve of what people replay most. Press N for the next one, or tick a box to play only those. The transcript follows along: press H to highlight the line being said, and add your note.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/watch-dark.png"><img src="docs/images/watch-light.png" alt="A video playing, with four key moments listed beside it. Below, a timeline with chapters, those moments, and a curve of what people replay most."></picture>

### Turn it into something you can use

Reports, articles, tutorials and posts, written from your videos with a citation behind each claim. Select a passage and say what to change: only that passage is rewritten, and you see each word that changed, with a way back. Turn a report into a thread or a summary, edits included. One click copies a post ready to paste.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/documents-dark.png"><img src="docs/images/documents-light.png" alt="A project's documents: the latest report at reading size, then an illustrated post and a tutorial."></picture>

### Know what every answer cost

By day, feature, model and project, as billed. Every call is logged and exports to CSV.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/usage-dark.png"><img src="docs/images/usage-light.png" alt="The usage screen: total cost, a chart of cost per day, and the split by feature, model and project."></picture>

<sub>Real screens, shown with made-up videos and figures.</sub>

## And also

- **Give Claude your library.** Switch on AI assistants in Settings and connect Claude Code or Claude Desktop with one click. Cursor and others that speak MCP work too. They search your transcripts and cite the second. If you allow it, they add videos and save documents too. No OpenRouter key needed.
- **Find anything with ⌘K** (Ctrl K on Windows and Linux). A project, a document, a video, or the second something was said.
- **Choose good videos.** Narrow results by length and date, sort them, and see which ones you already have.
- **Leave and come back.** Videos go on where you left them, and a notification says when long work is done.
- **Ask your whole library.** One search across every transcript you have saved. Exact words are free and work offline.
- **Follow channels and topics.** Get a brief on what is new, what contradicts what you already have, and which minutes to watch.
- **Keep a good answer.** Save any chat answer as a document, with its citations.
- **Take it with you.** Save documents and highlights to your Obsidian vault, paste them into Notion or Google Docs, or share a report as one web page. Every citation stays a link to that second. Word, PDF and Markdown too.
- **Send from YouTube.** A bookmark in your browser opens the video, playlist or channel you are on in the app.
- **Paste almost anything.** A topic, a video, a playlist or a whole channel.
- **No captions? No problem.** Whisper transcribes the video on your computer. It also replaces captions that YouTube got wrong, and the app tells you when they look like it.
- **Know what your videos are worth.** Each project has an overview: whether one channel dominates, how old the videos are, how much is said, and which ones your documents never cite. Free and offline.
- **Read what's on screen.** Code, charts, slides and quantities that are shown but never said. AI reads them when you ask, on the videos you choose, for a price it tells you first. Answers and reports then cite them like the rest. Needs Claude Code, Codex, or an OpenRouter model that can see.
- **Nothing is lost by accident.** Deletions can be undone for 30 days, and the app backs itself up every day you use it.
- **Use the plan you have.** Choose Claude Code, Codex, Vibe or Antigravity in Settings, and the app runs it on your computer instead of OpenRouter. No key needed, except for illustrations. See [the conditions](#using-a-plan-you-have).
- **Pick your model.** Mistral 5 Flash, DeepSeek V4.1 Flash and FLUX 3 Klein are recommended. Any other OpenRouter text or image model works.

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

There is no public download yet, so build it once. You need Node 22, Rust 1.94 or later, CMake, and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
npm run setup       # downloads yt-dlp, collects licences
npm run app:build   # the installer is in src-tauri/target/release/bundle
```

Open the app and look around the example project, made from three NASA videos. It needs no key. Then paste an [OpenRouter key](https://openrouter.ai/keys) and ask something of your own. Searching, watching and transcripts work without one.

### Using a plan you have

Claude Code, Codex, Vibe and Antigravity can run AI instead of OpenRouter.

Install the tool and sign in to it yourself, then choose it in **Settings, AI**. The app runs its command on your computer, with the tool's own abilities switched off, and never sees your credentials.

You do this with your own account and at your own risk. These companies have rules about using a personal plan through other software, and they change. Check that yours allows it: [Anthropic](https://code.claude.com/docs/en/legal-and-compliance), [OpenAI](https://openai.com/policies/terms-of-use/), [Mistral AI](https://legal.mistral.ai/terms), [Google](https://antigravity.google/terms). Google can suspend your access to Antigravity if it sees this use as a “raw model proxy”. An API key set up in the tool works too.

It is used and tested on macOS with Apple silicon. The code targets Windows and Linux too, but neither has been tried yet.

If searches or captions stop working, YouTube has probably changed something. The app gets a corrected yt-dlp by itself as soon as there is one.

## Contribute

[Developing](docs/developing.md) covers setup, tests, debugging and releases. [Design](docs/design.md) explains how it is built and why.

## Licence

[MIT](LICENSE). Free to use, change and share, at your own risk and without any warranty.

<sub>Not affiliated with YouTube, Google, OpenRouter, Anthropic, OpenAI or Mistral AI. Their names and logos are theirs. The licences of the open source software inside are listed in Settings, under About.</sub>
