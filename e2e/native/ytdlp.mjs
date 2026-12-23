// Stands in for yt-dlp: same arguments and output shapes, no network.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const after = (flag) => args[args.indexOf(flag) + 1];
const last = args.at(-1);
const info = (n, topic = 'Topic') => ({
  id: `vid${String(n).padStart(8, '0')}`, title: `${topic} part ${n}`, description: `About ${topic}`, channel: `Channel ${n}`, channel_id: `c${n}`,
  duration: 1200, view_count: 1000 * n, timestamp: 1760000000, language: 'en', subtitles: {}, automatic_captions: { 'en-orig': [{}], en: [{}], fr: [{}] },
  like_count: 4200, channel_follower_count: 98000, chapters: [{ start_time: 0, end_time: 300, title: 'Opening part' }, { start_time: 300, end_time: 1200, title: 'Second part' }],
  heatmap: Array.from({ length: 100 }, (_, i) => ({ start_time: i * 12, end_time: i * 12 + 12, value: i === 50 ? 1 : 0.2 })),
});
// Three pictures in 24 seconds: someone talking, then two "slides".
if (args.includes('--max-filesize')) copyFileSync(new URL('../picture.mp4', import.meta.url), after('-o').replace('%(ext)s', 'mp4'));
else if (args.includes('--version')) console.log('2026.01.01');
else if (args.includes('--flat-playlist')) {
  const [, topic] = last.match(/^ytsearch\d+:(.*)$/) ?? [];
  // Channels, playlists and "this week" results come as pages.
  if (!topic) {
    const { pathname, searchParams } = new URL(last);
    const name = (searchParams.get('search_query') && `${searchParams.get('search_query')} ${searchParams.get('sp')}`) ?? (pathname.startsWith('/playlist') ? 'Listed' : 'Channel upload');
    const entries = Array.from({ length: 3 }, (_, i) => ({ ...info(500 + i, name), timestamp: Math.floor(Date.now() / 1000) - 3600 }));
    console.log(JSON.stringify({ title: name, channel: 'Channel 500', channel_id: 'c500', playlist_count: 3, entries }));
    process.exit();
  }
  const [from, to] = after('--playlist-items').split('-').map(Number);
  console.log(JSON.stringify({ entries: Array.from({ length: to - from + 1 }, (_, i) => info(from + i, topic)) }));
} else if (args.includes('--load-info-json')) {
  const { id } = JSON.parse(readFileSync(after('--load-info-json'), 'utf8'));
  // Anything but the original track would be refused by YouTube.
  if (after('--sub-langs') !== 'en-orig') { console.error('ERROR: HTTP Error 429: Too Many Requests'); process.exit(1); }
  const events = Array.from({ length: 200 }, (_, i) => ({ tStartMs: i * 5000, dDurationMs: 5000, segs: [{ utf8: `${id} says line ${i}` }] }));
  writeFileSync(after('-o').replace('%(ext)s', 'en-orig.json3'), JSON.stringify({ events }));
} else {
  const id = new URL(last).searchParams.get('v');
  if (id === 'gone0000000') { console.error(`ERROR: [youtube] ${id}: Video unavailable`); process.exit(1); }
  console.log(JSON.stringify(info(Number(id.slice(3)) || 1)));
}
