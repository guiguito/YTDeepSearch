// Downloads the pinned yt-dlp build for one platform into src-tauri/resources/yt-dlp.
// Usage: node scripts/fetch-ytdlp.mjs [darwin|win32|linux] [x64|arm64]
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION = '2026.12.12';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [platform = process.platform, arch = process.arch] = process.argv.slice(2);

// [release asset, executable inside it]. Folder builds: they start about 6x faster than the single file.
const ASSETS = {
  'darwin-arm64': ['yt-dlp_macos.zip', 'yt-dlp_macos'],
  'darwin-x64': ['yt-dlp_macos.zip', 'yt-dlp_macos'],
  'win32-x64': ['yt-dlp_win.zip', 'yt-dlp.exe'],
  'win32-arm64': ['yt-dlp_win_arm64.zip', 'yt-dlp_arm64.exe'],
  'linux-x64': ['yt-dlp_linux.zip', 'yt-dlp_linux'],
  'linux-arm64': ['yt-dlp_linux_aarch64.zip', 'yt-dlp_linux_aarch64'],
};
const entry = ASSETS[`${platform}-${arch}`];
if (!entry) throw new Error(`No yt-dlp build for ${platform}-${arch}`);
const [asset, exe] = entry;

const dest = join(root, 'src-tauri/resources/yt-dlp');
const stamp = join(dest, 'VERSION');
const wanted = `${VERSION} ${asset}`;
if (existsSync(stamp) && readFileSync(stamp, 'utf8') === wanted) {
  console.log(`yt-dlp ${wanted} already present`);
  process.exit(0);
}

const base = `https://github.com/yt-dlp/yt-dlp/releases/download/${VERSION}`;
const get = async (name) => {
  const res = await fetch(`${base}/${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
};
const [sums, zip] = await Promise.all([get('SHA2-256SUMS'), get(asset)]);
const expected = sums.toString().split('\n').map((l) => l.trim().split(/\s+/)).find(([, n]) => n === asset)?.[0];
const actual = createHash('sha256').update(zip).digest('hex');
if (!expected || expected !== actual) throw new Error(`Checksum mismatch for ${asset}`);

const tmp = `${dest}.tmp`;
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const zipPath = join(tmp, asset);
writeFileSync(zipPath, zip);
// bsdtar ships with macOS and Windows and reads zip; Linux CI images have unzip.
if (platform === 'linux' || process.platform === 'linux') execFileSync('unzip', ['-q', zipPath, '-d', tmp]);
else execFileSync('tar', ['-xf', zipPath, '-C', tmp]);
rmSync(zipPath);
if (!existsSync(join(tmp, exe))) throw new Error(`${exe} missing from ${asset}`);
if (process.platform !== 'win32') chmodSync(join(tmp, exe), 0o755);
writeFileSync(join(tmp, 'VERSION'), wanted);
rmSync(dest, { recursive: true, force: true });
renameSync(tmp, dest);
console.log(`yt-dlp ${wanted} ready`);
