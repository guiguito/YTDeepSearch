# How right are the answers?

Measured on 22 December 2026 with the code the app runs, on real videos and live models.

**The test.** 20 videos on 5 topics (bread, heat pumps, sleep, Rust, and photography in French), 25 questions they can answer and 5 they cannot. Both recommended models answered all 30. From each answer, up to 5 timed citations were judged by a stronger model from another company, Claude Sonnet 5.6, which read the transcript around the cited second.

## Citations

| | Mistral 5 Flash | DeepSeek V4.1 Flash |
| --- | --- | --- |
| The passage backs up the sentence | **96%** (108 of 112) | **92%** (111 of 121) |
| It backs up only part of it | 4% (4) | 8% (10) |
| It does not back it up | 0 | 0 |
| Says so when the videos do not cover the question | 5 of 5 | 5 of 5 |
| Average cost of an answer | $0.0010 | $0.0009 |

Mistral stays the default. The gap between the two is small enough to be chance.

## Reports and deep research

Only with Mistral 5 Flash: a full report on each of the 5 topics, and 2 deep research runs that used 18 and 19 videos. 12 citations per report and 20 per research run were judged the same way.

| | Reports | Deep research |
| --- | --- | --- |
| The passage backs up the sentence | **92%** (55 of 60) | **93%** (37 of 40) |
| It backs up only part of it | 5% (3) | 8% (3) |
| It does not back it up | 3% (2) | 0 |
| Citations in one text | 161 to 252 | 70 and 82 |
| Cost of one | under $0.01 | under $0.04 |

A long report has many citations, so expect a handful of weak ones in each.

## Editing a passage, turning a report into something else

Measured on 23 December 2026 with Mistral 5 Flash, on the 5 reports above: 20 passages changed, 15 conversions (LinkedIn post, X thread, executive summary). 40 new or reworded citations from the edits and 40 from the conversions were judged.

| | Passage edits | Conversions |
| --- | --- | --- |
| The passage backs up the sentence | **95%** (38 of 40) | **80 to 88%** (32 and 35 of 40) |
| It backs up only part of it | 5% (2) | 10 to 18% (4 and 7) |
| It does not back it up | 0 | 3% (1) |
| Citations that point nowhere, or were made up | 0 | 0 |
| Average cost | $0.0004 | $0.0011 |

The conversions were judged twice, on the same texts, which shows how much the referee itself varies. A post squeezes several points into one sentence, so more of its citations back up only a part. They go through the same check as everything else.

## The check that turns citations amber

74 correct citations were spoiled on purpose: 35 now point to another part of the video, and 39 had one fact changed. The models had also written 22 weak ones by themselves.

| | Mistral 5 Flash | DeepSeek V4.1 Flash |
| --- | --- | --- |
| Finds a citation that points elsewhere | 91% (32 of 35) | 86% (30 of 35) |
| Finds a changed fact | 97% (38 of 39) | 100% (39 of 39) |
| Finds the weak ones the models wrote | 64% (14 of 22) | 55% (12 of 22) |
| Flags a sentence that is fine | 8% (10 of 120) | 8% to 12% |

It is good at catching what is wrong, and lets about a third of the small overstatements through. No amber means "probably right", not "proven".

## What it changed

- **Citations are judged together.** The check used to look at one passage at a time, so it had to excuse whatever that passage did not say. It now reads every passage behind a sentence and names what none of them says. On the 22 weak citations, that took Mistral from 5 found to 14. 14 of the 22 were read while tuning it; of the 8 that were kept aside, it went from 2 to 7.
- **It hears more and knows which video it is.** 110 seconds instead of 75, with the title and channel. That cut false alarms from 13% to 8%.
- **It no longer runs out of room.** It sent 25 citations at a time, and one request in eight came back empty or cut off. It now sends about 10, and one failed request no longer hides what the others found.
- **Sentences with inline code are read whole.** They used to reach the check without their beginning.
- **No separate model for the check.** Claude Haiku 5.5 found fewer than Mistral did, at twice the price.

## Limits

- The referee is a model too. All 14 of its "partly" rulings and 14 of its approvals were read by the AI agent that ran the test: the rulings were fair, and one approval was generous. No person has reviewed them.
- 20 videos, 2 research questions and one run. Expect a few points either way.
- It measures whether citations hold up. It does not measure whether an answer leaves something out, or whether the speaker is right.
- The 22 weak citations are few, so read those percentages as rough.
- A sentence the check flagged was judged once more by the referee, with all its passages. For DeepSeek, 5 flagged sentences were left unjudged, hence the range.

## Run it again

```bash
npm run app:debug
npm run eval -- quality   # answers: about 6 minutes, $1.05
npm run eval -- reports   # reports and research: about 10 minutes, $0.43
npm run eval -- edits     # passage edits and conversions: a minute, $0.25
npm run eval -- check     # only the check, against the rulings above: a minute, a few cents
```

They need an OpenRouter key in `OPENROUTER_API_KEY` or `.env`, and must first run in this order. Nearly all of the cost is the referee. `EVAL_MODELS` and `EVAL_REFEREE` choose other models. Paid results are kept in `eval/.data`, so a run that stops goes on from there. Delete that folder to start over. The questions are in [questions.json](../eval/questions.json).

After changing `lib/ai/check.ts`, run the last one: it replays what the referee already judged.

## Reading the screen

A small trial in December 2026: five videos (a coding tutorial, a review with charts, a slide talk, a silent recipe, an
interview) and 18 questions about things that were shown, written with their answers before any model ran.

| | Fully right |
| --- | --- |
| Captions only | 2 of 18 |
| With the screen read, first try | 15 of 18 |
| After silent videos got more, smaller pictures | 18 of 18 |

Claude Sonnet read and answered. The last step was tuned on the same recipe it was measured on, so expect less elsewhere.
Mistral 5 Flash, tried on two of the videos, got the chart values that were checked right for half a cent per video, but
misread one number and missed one function in the coding tutorial. Check code against the video.
