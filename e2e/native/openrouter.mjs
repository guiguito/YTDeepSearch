// A mock OpenRouter on a free local port. Adds up what it "billed", to compare with the app's own log.
import { createServer } from 'node:http';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqPlfDwADgwGAoHx0vgAAAABJRU5ErkJggg==';
const text = (id, name) => ({ id, name, description: '', created: 1, context_length: 128000, architecture: { output_modalities: ['text'] }, pricing: { prompt: '0.0000001', completion: '0.0000004' } });

function answer(prompt) {
  if (prompt.includes('worth opening in full size')) return '[{"n":2},{"n":3},{"n":99}]';
  if (prompt.includes('Write down what each one shows')) return '[{"n":1,"shows":"Red: 420\\nBlue: 260"}]';
  if (prompt.includes('You write YouTube search queries')) return '[{"query":"alpha","reason":"a"},{"query":"beta","reason":"b"}]';
  if (prompt.includes('Suggest 5 follow-up searches')) return '[{"query":"gamma","reason":"g"}]';
  if (prompt.includes('You select the most useful')) {
    const ids = [...prompt.matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
    return JSON.stringify(ids.map((videoId, i) => ({ videoId, relevanceScore: 95 - i, qualityScore: 80, reasoning: 'Good.', isRecommended: i < 3 })));
  }
  if (prompt.includes('opening questions')) return '[{"question":"What is alpha?","category":"overview"}]';
  if (prompt.includes('image-generation prompt')) return 'A quiet library at dusk.';
  if (prompt.includes('Write search phrases')) return '[{"query":"line 18"}]';
  if (prompt.includes('Check the citations')) return JSON.stringify(prompt.split(/^#(?=\d+$)/m).slice(1).map((item) => ({ i: parseInt(item, 10), passages: item.match(/^Passage \d/gm).map(() => 'yes'), missing: '' })));
  if (prompt.includes('Pick the passages')) return '[{"start":"1:30","end":"2:30","title":"The first point"}]';
  if (prompt.includes('personal library of YouTube transcripts')) return 'It is on line 18 [1 @ 1:30].';
  if (prompt.includes('You brief someone')) return '# Fresh uploads\n\nThey say line 18 [1 @ 1:30].';
  if (prompt.includes('You plan YouTube searches')) return '[{"query":"delta","reason":"d"}]';
  if (prompt.includes('decide what to look for next')) return '[]';
  if (prompt.includes('Take notes from one video')) return '[{"at":"1:30","point":"Line 18 matters"}]';
  if (prompt.includes('take a finished research report further')) return '[{"query":"epsilon","reason":"e"}]';
  if (prompt.includes('You update a research report')) return '# Delta explained\n\nLine 18 matters most here [1 @ 1:30].\n\nEpsilon adds to it [2 @ 1:30].';
  if (prompt.includes('You write a research report')) return '# Delta explained\n\nLine 18 matters most here [1 @ 1:30].';
  if (prompt.includes('You are a study assistant')) return 'Alpha comes first [1 @ 1:30], é ü 漢字.';
  if (prompt.includes('Rewrite only the passage')) return 'Alpha always comes first [1 @ 1:30].';
  if (prompt.includes('You turn a finished document')) return '# Turned into a post\n\nAlpha comes first [1 @ 1:30].';
  return '# Findings\n\nAlpha comes first [1 @ 1:30].';
}

export async function mockOpenRouter() {
  const billed = { total: 0, calls: 0 };
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const json = (status, body, headers = {}) => res.writeHead(status, { 'content-type': 'application/json', ...headers }).end(JSON.stringify(body));
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/models') return json(200, { data: [text('mistralai/mistral-5-flash', 'Mistral 5 Flash'), text('deepseek/deepseek-v4.1-flash-1214', 'DeepSeek V4.1 Flash')] });
    if (pathname === '/images/models') return json(200, { data: [{ id: 'black-forest-labs/flux-3-image-klein', name: 'FLUX 3 Klein', created: 1, architecture: { output_modalities: ['image'] }, supported_parameters: { aspect_ratio: { values: ['1:1', '16:9'] } } }] });
    if (pathname.endsWith('/endpoints')) return json(200, { endpoints: [{ pricing: [{ billable: 'output_image', unit: 'image', cost_usd: 0.009 }] }] });
    // What the stand-in for the `claude` command answers with. It counts in a plan, so nothing is billed.
    if (pathname === '/plan') return res.end(answer(raw));
    if (req.headers.authorization !== 'Bearer sk-or-test') return json(401, { error: { message: 'No' } });
    if (pathname === '/key') return json(200, { data: { usage: 1, limit_remaining: null } });
    if (pathname === '/images') {
      billed.total += 0.009; billed.calls++;
      return json(200, { data: [{ b64_json: PNG }], usage: { cost: 0.009 } }, { 'x-generation-id': 'img-1' });
    }
    if (pathname === '/chat/completions') {
      const cost = 0.00025;
      billed.total += cost; billed.calls++;
      const out = Buffer.from(answer(JSON.parse(raw).messages.map((m) => (Array.isArray(m.content) ? m.content.map((c) => c.text ?? '').join('\n') : m.content)).join('\n')));
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write(': OPENROUTER PROCESSING\n\n');
      const chunk = (o) => `data: ${JSON.stringify({ id: 'gen-1', provider: 'Mock', ...o })}\n\n`;
      const body = Buffer.from([...out.toString().match(/[\s\S]{1,9}/gu)].map((content) => chunk({ choices: [{ delta: { content } }] })).join('')
        + chunk({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 100, cost } }) + 'data: [DONE]\n\n');
      // Cut anywhere, including inside a character, as a network would.
      for (let i = 0; i < body.length; i += 101) { res.write(body.subarray(i, i + 101)); await new Promise((r) => setTimeout(r, 1)); }
      return res.end();
    }
    json(404, { error: { message: pathname } });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, billed, close: () => { server.closeAllConnections(); server.close(); } };
}
