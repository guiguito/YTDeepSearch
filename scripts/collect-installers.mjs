// Copies the installers of a build into dist/ under names people can choose from.
// Usage: node scripts/collect-installers.mjs <name> [rust target]
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { extname, join } from 'node:path';

const [name, target = ''] = process.argv.slice(2);
if (!name) throw new Error('Say which build this is, such as mac-apple-silicon');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const bundles = join('src-tauri/target', target, 'release/bundle');
const found = ['dmg', 'nsis', 'appimage', 'deb']
  .map((d) => join(bundles, d))
  .filter(existsSync)
  // Older builds may still be there.
  .flatMap((d) => readdirSync(d).filter((f) => f.includes(`_${version}_`) && /\.(dmg|exe|AppImage|deb)$/.test(f)).map((f) => join(d, f)));
if (!found.length) throw new Error(`No installer for ${version} in ${bundles}`);
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const f of found) {
  const to = `dist/YouTube-Deep-Search-${version}-${name}${extname(f)}`;
  copyFileSync(f, to);
  console.log(to);
}
