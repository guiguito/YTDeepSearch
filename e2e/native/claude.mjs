// Stands in for the `claude` command: adds and removes servers in the home folder it is given, and answers.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [group, what, ...rest] = process.argv.slice(2);
if (group === 'auth') {
  console.log(JSON.stringify({ loggedIn: true }));
  process.exit();
}
if (group === '-p') {
  const args = process.argv.slice(2);
  // Transcripts are the words of strangers: it must never get a tool, nor a folder with something in it.
  if (args[args.indexOf('--tools') + 1] !== '' || readdirSync('.').length) { console.error('Error: not locked down'); process.exit(1); }
  const say = (o) => console.log(JSON.stringify(o));
  const text = readFileSync(args[args.indexOf('--system-prompt-file') + 1], 'utf8') + readFileSync(0, 'utf8');
  const answer = await (await fetch(`${process.env.YDS_OPENROUTER_URL}/plan`, { method: 'POST', body: text })).text();
  say({ type: 'system', subtype: 'init', model: 'claude-stand-in', tools: [] });
  for (const t of answer.match(/[\s\S]{1,9}/gu)) say({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } });
  say({ type: 'result', is_error: false, result: answer, usage: { input_tokens: 900, output_tokens: 100 } });
  process.exit();
}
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
