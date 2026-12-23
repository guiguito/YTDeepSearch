// Stands in for the `claude` command: only adds and removes servers, in the home folder it is given.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [group, what, ...rest] = process.argv.slice(2);
const file = join(process.env.HOME, '.claude.json');
let settings = {};
try { settings = JSON.parse(readFileSync(file, 'utf8')); } catch { /* first use */ }
settings.mcpServers ??= {};
const user = rest.includes('user');
if (group !== 'mcp' || !user) { console.error(`Unexpected: ${process.argv.slice(2).join(' ')}`); process.exit(1); }
if (what === 'remove') delete settings.mcpServers[rest.at(-1)];
else {
  const at = rest.indexOf('--');
  const name = rest[at - 1];
  if (settings.mcpServers[name]) { console.error(`MCP server ${name} already exists in user config`); process.exit(1); }
  settings.mcpServers[name] = { type: 'stdio', command: rest[at + 1], args: rest.slice(at + 2), env: {} };
}
writeFileSync(file, JSON.stringify(settings));
