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

## The check that turns citations amber

To see whether it works, 74 correct citations were spoiled on purpose: 35 now point to another part of the video, and 39 had one fact changed.

| | Mistral 5 Flash | DeepSeek V4.1 Flash |
| --- | --- | --- |
| Finds a citation that points elsewhere | 91% (32 of 35) | 94% (33 of 35) |
| Finds a changed fact | 97% (38 of 39) | 92% (36 of 39) |
| Finds the partly right ones the models wrote themselves | 57% (8 of 14) | 57% (8 of 14) |
| Flags a citation that is fine | 2% (5 of 219) | 5% (10 of 219) |

So it is good at catching what is wrong, and lets about half of the small overstatements through. No amber means "probably right", not "proven".

## What it changed

The check used to send 25 citations at a time. One request in eight ran out of room before it answered, and its citations stayed unchecked. It now sends 10 at a time: none of the 48 requests since has failed. One failed request no longer hides what the others found.

## Limits

- The referee is a model too. All 14 of its "partly" rulings and 14 of its approvals were read by the AI agent that ran the test: the rulings were fair, and one approval was generous. No person has reviewed them.
- 20 videos and one run. Expect a few points either way.
- It measures whether citations hold up. It does not measure whether an answer leaves something out, or whether the speaker is right.
- Written reports and deep research were not measured.

## Run it again

```bash
npm run app:debug
npm run eval
```

It needs an OpenRouter key in `OPENROUTER_API_KEY` or `.env`, takes about 6 minutes, and cost $1.05, nearly all of it for the referee. `EVAL_MODELS` and `EVAL_REFEREE` choose other models. Paid results are kept in `eval/.data`, so a run that stops goes on from there. Delete that folder to start over. The questions are in [questions.json](../eval/questions.json).
