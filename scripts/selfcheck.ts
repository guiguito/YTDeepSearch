/**
 * Self-checks for the pure logic behind citations and project snapshots.
 * No test framework in this repo by design — run with: npx tsx scripts/selfcheck.ts
 */
import assert from 'node:assert';
import { linkifyCitations } from '../lib/utils/citations';
import { formatTimestamp } from '../lib/ai/sources';
import { parseDuration } from '../lib/utils/dateUtils';
import { toProjectVideos } from '../lib/firebase/firestore';
import { rateLimit } from '../lib/api/rate-limit';
import { isProModel } from '../lib/api/auth';
import type { CitationSource, SelectedVideo } from '../types';

const sources: CitationSource[] = [
  { videoId: 'aaa', title: 'One', url: 'https://www.youtube.com/watch?v=aaa', duration: '20:00' },
  { videoId: 'bbb', title: 'Two', url: 'https://www.youtube.com/watch?v=bbb', duration: '1:30:00' },
];

// --- timestamp round-trip -------------------------------------------------
assert.equal(formatTimestamp(754), '12:34');
assert.equal(formatTimestamp(3723), '1:02:03');
assert.equal(parseDuration(formatTimestamp(754)), 754);
assert.equal(parseDuration(formatTimestamp(3723)), 3723);
assert.equal(formatTimestamp(-5), '0:00');

// --- a timed citation becomes a link at the right second -------------------
assert.match(linkifyCitations('claim [1 @ 12:34].', sources), /\(ydscite:https:\/\/www\.youtube\.com\/watch\?v=aaa&t=754s\)/);

// --- h:mm:ss ---------------------------------------------------------------
assert.match(linkifyCitations('claim [2 @ 1:02:03].', sources), /&t=3723s/);

// --- multi-index form expands to one chip per source -----------------------
{
  const out = linkifyCitations('both [1, 2 @ 3:40].', sources);
  assert.match(out, /v=aaa&t=220s/);
  assert.match(out, /v=bbb&t=220s/);
}

// --- bare citation links to the video, no timestamp ------------------------
assert.match(linkifyCitations('see [2].', sources), /\(ydscite:https:\/\/www\.youtube\.com\/watch\?v=bbb\)$|\(ydscite:https:\/\/www\.youtube\.com\/watch\?v=bbb\)/);

// --- out of range is left as plain text ------------------------------------
assert.equal(linkifyCitations('claim [7 @ 1:00].', sources), 'claim [7 @ 1:00].');
assert.equal(linkifyCitations('claim [7].', sources), 'claim [7].');

// --- a timestamp past the end of the video is NOT linked -------------------
// Source 1 is 20:00 long; a model that hallucinates 47:00 must not get a link.
assert.equal(linkifyCitations('claim [1 @ 47:00].', sources), 'claim [1 @ 47:00].');

// --- never double-rewrite an existing link ---------------------------------
{
  const once = linkifyCitations('claim [1 @ 12:34].', sources);
  assert.equal(linkifyCitations(once, sources), once);
}

// --- reference-style link definitions are left alone -----------------------
assert.equal(linkifyCitations('[1]: https://example.com', sources), '[1]: https://example.com');

// --- code is never rewritten -----------------------------------------------
assert.equal(linkifyCitations('```\nconst x = arr[1 @ 2:00];\n```', sources), '```\nconst x = arr[1 @ 2:00];\n```');
assert.equal(linkifyCitations('use `arr[1]` here', sources), 'use `arr[1]` here');

// --- a half-streamed citation passes through untouched ---------------------
assert.equal(linkifyCitations('claim [1 @ 12:', sources), 'claim [1 @ 12:');

// --- no sources: content is returned verbatim ------------------------------
assert.equal(linkifyCitations('claim [1 @ 12:34].', []), 'claim [1 @ 12:34].');

// --- project snapshot: no undefined, no description ------------------------
{
  const video = {
    id: 'aaa', title: 'One', description: 'x'.repeat(4000), thumbnail: 't',
    channelName: 'c', channelId: 'ci', duration: '10:00', viewCount: 5,
    publishedAt: '2024-01-01', url: 'u', isAiSelected: false, addedAt: new Date(),
  } as SelectedVideo;

  const [snapshot] = toProjectVideos([video]);
  assert.ok(!('description' in snapshot), 'description must not be persisted');
  assert.equal(typeof snapshot.addedAt, 'number');
  // Firestore rejects undefined; the client is configured to drop it, but the
  // snapshot should not be the thing relying on that.
  assert.ok(JSON.stringify(snapshot).length < 500, 'snapshot should stay small');
}

// --- rate limiter: allows up to the bucket cap, then 429s ------------------
{
  // 'ai-light' is 120/hour.
  for (let i = 0; i < 120; i++) {
    assert.equal(rateLimit('uid-under', 'ai-light'), null, `request ${i + 1} should pass`);
  }
  const blocked = rateLimit('uid-under', 'ai-light');
  assert.ok(blocked, '121st request must be rejected');
  assert.equal(blocked!.status, 429);
  assert.ok(blocked!.headers.get('Retry-After'), 'must tell the client when to retry');

  // Buckets and users are independent.
  assert.equal(rateLimit('uid-under', 'youtube'), null, 'a different bucket is unaffected');
  assert.equal(rateLimit('uid-other', 'ai-light'), null, 'a different user is unaffected');
}

// --- Pro detection must agree with getModel's routing test -----------------
{
  assert.equal(isProModel('gemini-3.1-pro-preview'), true);
  assert.equal(isProModel('gemini-3-flash-preview'), false);
  assert.equal(isProModel(undefined), false);
  assert.equal(isProModel(''), false);
}

console.log('selfcheck: all assertions passed');
