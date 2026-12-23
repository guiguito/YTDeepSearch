// Collects the licence texts of everything the app ships into src-tauri/resources/LICENSES.txt.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

const lock = json(join(root, 'package-lock.json')).packages;
const npm = Object.entries(lock)
  .filter(([path, p]) => path && !p.dev && !p.optional)
  .map(([path, p]) => ({ name: `${path.split('node_modules/').pop()} ${p.version}`, license: p.license, dir: join(root, path) }));

// Every platform's crates, so the file is the same wherever it is made.
const cargo = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--manifest-path', join(root, 'src-tauri/Cargo.toml')], { maxBuffer: 1 << 28 }));
const crates = cargo.packages
  .filter((p) => p.source)
  .map((p) => ({ name: `${p.name} ${p.version}`, license: p.license, dir: dirname(p.manifest_path) }));

// whisper.cpp is C++ inside its Rust wrapper, with its own licence.
const whisper = crates.find((c) => c.name.startsWith('whisper-rs-sys '));
crates.push({ name: 'whisper.cpp', license: 'MIT', dir: join(whisper.dir, 'whisper.cpp') });

const texts = new Map(); // text hash -> { text, names }
const bare = [];
for (const p of [...npm, ...crates]) {
  const files = readdirSync(p.dir, { withFileTypes: true }).filter((f) => f.isFile() && /^(licen[cs]e|copying|notice|unlicense)/i.test(f.name));
  if (!files.length) bare.push(`${p.name}: ${p.license ?? 'see its source'}`);
  for (const f of files) {
    const text = readFileSync(join(p.dir, f.name), 'utf8').trim();
    const key = createHash('sha256').update(text.replace(/\s+/g, ' ')).digest('hex');
    const seen = texts.get(key) ?? { text, names: new Set() };
    texts.set(key, { ...seen, names: seen.names.add(p.name) });
  }
}
bare.push('Lobe Icons, for the logos of AI providers: MIT, https://github.com/lobehub/lobe-icons. The logos belong to their companies');
if (npm.length < 20 || crates.length < 100) throw new Error(`Too few packages found: ${npm.length} npm, ${crates.length} Rust`);

const rule = '-'.repeat(80);
const out = [
  'Open source software in this app.\n',
  'yt-dlp, and the software it contains, is in the yt-dlp folder beside this file.\nIts licences are in yt-dlp/_internal/THIRD_PARTY_LICENSES.txt. Source: https://github.com/yt-dlp/yt-dlp\n',
  'The Whisper speech model, downloaded on request, is under the MIT licence. Source: https://github.com/openai/whisper\n',
  ...[...texts.values()].map((t) => `${rule}\n${[...t.names].sort().join(', ')}\n${rule}\n\n${t.text}\n`),
  `${rule}\nPackages that name their licence without including its text\n${rule}\n\n${bare.sort().join('\n')}\n`,
].join('\n');
mkdirSync(join(root, 'src-tauri/resources'), { recursive: true });
writeFileSync(join(root, 'src-tauri/resources/LICENSES.txt'), out);
console.log(`Licences of ${npm.length} npm packages and ${crates.length} crates, ${bare.length} without a text, ${(out.length / 1e6).toFixed(1)} MB`);
