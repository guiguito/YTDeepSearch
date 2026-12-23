// A small MCP client: starts the app's own program with `mcp`, as Claude or Cursor would.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

export function assistant(binary, env, patience = 15_000) {
  const child = spawn(binary, ['mcp'], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map();
  const stray = [];
  let errors = '';
  child.stderr.on('data', (d) => { errors += d; });
  createInterface({ input: child.stdout }).on('line', (line) => {
    // Anything that is not a message would break a real client.
    try { const m = JSON.parse(line); waiting.get(m.id)?.(m); } catch { stray.push(line); }
  });
  let id = 0;
  const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const ask = (method, params = {}) => new Promise((resolve, reject) => {
    const mine = ++id;
    const timer = setTimeout(() => reject(new Error(`No answer to ${method}\n${errors}`)), patience);
    waiting.set(mine, (m) => { clearTimeout(timer); resolve(m); });
    send({ id: mine, method, params });
  });
  return {
    ask, stray,
    notify: (method) => send({ method }),
    async call(name, args = {}, more = {}) {
      const { result, error } = await ask('tools/call', { name, arguments: args, ...more });
      if (error) throw new Error(JSON.stringify(error));
      return { ok: !result.isError, text: result.content.map((c) => c.text).join('') };
    },
    /** Clients close the input and expect the program to end by itself. */
    close: () => new Promise((resolve) => { const t = setTimeout(() => { child.kill('SIGKILL'); resolve(false); }, 5000); child.on('exit', () => { clearTimeout(t); resolve(true); }); child.stdin.end(); }),
  };
}
