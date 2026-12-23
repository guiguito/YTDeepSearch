import { Marked, marked, type Token, type Tokens } from 'marked';
import type { Content, Highlight, Source } from '@/types';
import type { Verdict } from './ai/check';
import { backend, type Note } from './backend';
import { CITE, citedMoments, linkCitations, plain, videoUrl } from './citations';
import { clock } from './format';

export const fileName = (title: string) => title.replace(/[/\\:*?"<>|\n]+/g, '-').trim().slice(0, 80) || 'document';

/** The document's own first heading, without its markdown. */
export const firstHeading = (markdown: string) =>
  /^\s*#\s+(.+)/.exec(markdown)?.[1].replace(/\[\d[^\]]*\]|[*_`#]/g, '').trim().slice(0, 200) ?? '';

/** How a document begins, without its headings: out of place, they read like broken sentences. `content` may be cut anywhere, even inside a citation. */
export const opening = (content: string) => plain(content.replace(/\[[^\]\n]*$/, '').replace(/^ {0,3}#{1,6}\s.*$/gm, '').replace(/^\s*\|.*$/gm, '')).replace(/\n{2,}/g, '\n');

/** The main sections, in order. */
export const outline = (markdown: string): string[] =>
  marked.lexer(markdown).flatMap((t) => (t.type === 'heading' && t.depth === 2 ? [plain(t.text)] : []));

/** Text from strangers, kept from being read as Markdown. */
const escape = (s: string) => s.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#|]/g, '\\$&');

const CITE_LINK = new RegExp(String.raw`\[([^\]]*)\]\(${CITE}(\d+)(?::(\d+):\d+)?\)`, 'g');

/** For reading outside the app: citations open the video at that second, and a list says what the numbers mean. */
export function withSources({ content, sources }: Pick<Content, 'content' | 'sources'>): string {
  if (!sources.length) return content;
  const linked = linkCitations(content, sources).replace(CITE_LINK, (_, label: string, n: string, t?: string) => `[\\[${label}\\]](${videoUrl(sources[+n - 1].videoId, t === undefined ? undefined : +t)})`);
  return `${linked.trimEnd()}\n\n## Sources\n\n${sources.map((s, i) => `${i + 1}. [${escape(s.title)}](${videoUrl(s.videoId)}) by ${escape(s.channelName)}`).join('\n')}\n`;
}

/** A document for a folder of notes. The properties on top are what Obsidian and others read. */
export const documentNote = (c: Content): Note => ({
  key: `document:${c.id}`,
  title: c.title,
  // A JSON string is also a YAML string, whatever the title holds.
  text: `---\ntitle: ${JSON.stringify(c.title)}\ncreated: ${new Date(c.createdAt).toLocaleDateString('sv')}\n${c.sources.length ? `videos:\n${c.sources.map((s) => `  - ${videoUrl(s.videoId)}\n`).join('')}` : ''}---\n\n${withSources(c)}`,
});

const byVideo = (highlights: Highlight[]) => [...new Set(highlights.map((h) => h.videoId))].map((id) => highlights.filter((h) => h.videoId === id).sort((a, b) => a.start - b.start));
const lines = (hs: Highlight[]) => hs.map((h) => `- [${clock(h.start)}](${videoUrl(h.videoId, Math.floor(h.start))}) ${escape(h.text)}${h.note ? `\n  - Note: ${escape(h.note)}` : ''}`).join('\n');
const credit = ({ video }: Highlight) => `[${escape(video.title)}](${videoUrl(video.id)}) by ${escape(video.channelName)}`;

export const highlightsMarkdown = (highlights: Highlight[]): string =>
  `# Highlights\n\n${byVideo(highlights).map((hs) => `## ${escape(hs[0].video.title)}\n\nFrom ${credit(hs[0])}\n\n${lines(hs)}\n`).join('\n')}`;

/** One note per video, so each can grow on its own. */
export const highlightNotes = (highlights: Highlight[]): Note[] =>
  byVideo(highlights).map((hs) => ({
    key: `highlights:${hs[0].videoId}`,
    title: `Highlights from ${hs[0].video.title}`,
    text: `---\nvideos:\n  - ${videoUrl(hs[0].videoId)}\n---\n\n# Highlights from ${escape(hs[0].video.title)}\n\nFrom ${credit(hs[0])}\n\n${lines(hs)}\n`,
  }));

const text = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * HTML from a document a model wrote about what strangers said: its own tags are shown as text,
 * links only lead to web pages, and nothing is loaded from anywhere.
 */
export function toHtml(markdown: string, sources: Source[] = [], verdicts: (Verdict | null)[] = []): string {
  const safe = new Marked({
    renderer: {
      html: ({ text: raw }) => text(raw),
      image: ({ text: alt }) => text(alt),
      link({ href, tokens }) {
        const label = this.parser.parseInline(tokens);
        const cite = new RegExp(`^${CITE}(\\d+)(?::(\\d+):(\\d+))?$`).exec(href);
        if (cite) {
          const s = sources[+cite[1] - 1];
          const v = cite[3] === undefined ? null : verdicts[+cite[3]];
          const weak = v && v.verdict !== 'yes';
          // The brackets are for programs that drop the styling.
          return `<a class="cite${weak ? ' weak' : ''}" title="${text(weak ? v.reason || 'May not hold up' : s.title)}" href="${text(videoUrl(s.videoId, cite[2] === undefined ? undefined : +cite[2]))}"><span>[</span>${label}<span>]</span></a>`;
        }
        return /^https?:\/\//i.test(href) ? `<a href="${text(href)}">${label}</a>` : label;
      },
    },
  });
  return safe.parse(linkCitations(markdown, sources), { async: false });
}

/** Formatted text for Notion, Google Docs or an email, and Markdown for everything else. */
export async function copyRich(markdown: string): Promise<void> {
  const blob = (type: string, s: string) => new Blob([s], { type });
  await navigator.clipboard.write([new ClipboardItem({ 'text/html': blob('text/html', toHtml(markdown)), 'text/plain': blob('text/plain', markdown) })]);
}

const PAGE_CSS = `:root{color-scheme:light dark;--bg:#fff;--ink:#17142e;--soft:#5f5b7a;--line:#dfddeb;--fill:#efedf7;--link:#5a22d8;--moment:#006f87;--moment-bg:#dcf6fb;--warn:#8f5400;--warn-bg:#fff3dc}
@media(prefers-color-scheme:dark){:root{--bg:#17152b;--ink:#efedfa;--soft:#aba7c8;--line:#35325a;--fill:#26233f;--link:#a98cff;--moment:#6fe3f7;--moment-bg:#0f3b4a;--warn:#ffc46b;--warn-bg:#3a2c12}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:1.0625rem/1.7 system-ui,sans-serif;overflow-wrap:break-word}
main{max-width:44rem;margin:0 auto;padding:3rem 1.25rem 4rem}h1,h2,h3,h4{line-height:1.25;text-wrap:balance}h1{font-size:2rem;margin:0 0 1.5rem}h2{font-size:1.375rem;margin:2.5rem 0 .75rem}h3{font-size:1.125rem;margin:2rem 0 .5rem}
a{color:var(--link)}img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:.625rem;margin-bottom:2rem}
blockquote{margin:1.25rem 0;padding-left:1rem;border-left:2px solid var(--line);color:var(--soft)}code{background:var(--fill);border-radius:.25rem;padding:.1em .3em;font-size:.875em}pre{background:var(--fill);padding:1rem;border-radius:.5rem;overflow-x:auto}pre code{padding:0}
table{display:block;overflow-x:auto;border-collapse:collapse;font-size:.9375rem}th,td{border:1px solid var(--line);padding:.5rem .75rem;text-align:left;vertical-align:top}th{background:var(--fill)}hr{border:0;border-top:1px solid var(--line);margin:2rem 0}
.cite{display:inline-block;margin:0 .125rem;padding:0 .4rem;border-radius:.25rem;background:var(--moment-bg);color:var(--moment);font-size:.8125rem;line-height:1.5;text-decoration:none;white-space:nowrap}.cite:hover{text-decoration:underline}.cite span{display:none}.weak{background:var(--warn-bg);color:var(--warn);text-decoration:underline dotted}
footer{margin-top:3rem;padding-top:1.5rem;border-top:1px solid var(--line);font-size:.9375rem}footer h2{font-size:1.125rem;margin:0 0 .75rem}footer ol{padding-left:1.25rem}footer li{margin-bottom:.75rem}footer p{color:var(--soft)}.at{display:block}`;

/** The document as one file that works on its own: no scripts, nothing loaded, light and dark. */
export function toPage(c: Content, { verdicts, cover }: { verdicts?: (Verdict | null)[]; cover?: string } = {}): string {
  const moments = citedMoments(c.content, c.sources);
  const weak = verdicts?.some((v) => v && v.verdict !== 'yes');
  const body = toHtml(c.content, c.sources, verdicts);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<meta name="referrer" content="no-referrer">
<title>${text(c.title)}</title>
<style>${PAGE_CSS}</style>
</head>
<body>
<main>
${cover ? `<img src="${text(cover)}" alt="">\n` : ''}${firstHeading(c.content) ? '' : `<h1>${text(c.title)}</h1>\n`}${body}
<footer>
${c.sources.length ? `<h2>Sources</h2>
<ol>
${c.sources.map((s, i) => `<li><a href="${text(videoUrl(s.videoId))}">${text(s.title)}</a> by ${text(s.channelName)}${moments[i].length ? `<span class="at">${moments[i].map((t) => `<a class="cite" href="${text(videoUrl(s.videoId, t))}">${clock(t)}</a>`).join('')}</span>` : ''}</li>`).join('\n')}
</ol>
<p>Times open the video at that second.${weak ? ' The dotted ones may not hold up: when checked, the video said only part of the sentence, or something else.' : ''}</p>
` : ''}<p>Written with AI in YT DeepSearch, from what is said in these videos.</p>
</footer>
</main>
</body>
</html>
`;
}

export const exportPage = async (c: Content, verdicts?: (Verdict | null)[]) => {
  const cover = c.coverId ? await backend.imageData(c.coverId) : undefined;
  return backend.saveFile(`${fileName(c.title)}.html`, new Blob([toPage(c, { verdicts, cover })], { type: 'text/html' }));
};

export const exportDocx = async (c: Content) => backend.saveFile(`${fileName(c.title)}.docx`, await toDocx(c));

export async function toDocx(c: Content): Promise<Blob> {
  // Loaded on demand: it is the largest dependency and rarely needed.
  const d = await import('docx');
  const headings = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3, d.HeadingLevel.HEADING_4];
  type Style = { bold?: boolean; italics?: boolean; strike?: boolean; font?: string };
  type Inline = InstanceType<typeof d.TextRun> | InstanceType<typeof d.ExternalHyperlink>;
  type Block = InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>;

  const inline = (tokens: Token[] = [], style: Style = {}): Inline[] =>
    tokens.flatMap((t): Inline[] => {
      switch (t.type) {
        case 'strong': return inline(t.tokens, { ...style, bold: true });
        case 'em': return inline(t.tokens, { ...style, italics: true });
        case 'del': return inline(t.tokens, { ...style, strike: true });
        case 'codespan': return [new d.TextRun({ ...style, text: decode(t.text), font: 'Courier New' })];
        case 'br': return [new d.TextRun({ break: 1 })];
        case 'link': return [new d.ExternalHyperlink({ link: t.href, children: [new d.TextRun({ ...style, text: words(t.tokens), style: 'Hyperlink' })] })];
        default: return 'tokens' in t && t.tokens ? inline(t.tokens, style) : [new d.TextRun({ ...style, text: decode('text' in t ? t.text : t.raw) })];
      }
    });

  let lists = 0;
  const list = (l: Tokens.List, level: number, instance: number): Block[] =>
    l.items.flatMap((item) =>
      item.tokens.flatMap((t): Block[] => {
        if (t.type === 'list') return list(t as Tokens.List, level + 1, ++lists);
        if (t.type !== 'text' && t.type !== 'paragraph') return blocks([t]);
        return [new d.Paragraph({
          children: inline(('tokens' in t && t.tokens) || [t]),
          spacing: { after: 80 },
          ...(l.ordered ? { numbering: { reference: 'numbers', level: Math.min(level, 2), instance } } : { bullet: { level: Math.min(level, 8) } }),
        })];
      }),
    );

  const blocks = (tokens: Token[]): Block[] =>
    tokens.flatMap((t): Block[] => {
      switch (t.type) {
        case 'space': return [];
        case 'heading': return [new d.Paragraph({ heading: headings[Math.min(t.depth, 4) - 1], children: inline(t.tokens), spacing: { before: 280, after: 120 } })];
        case 'list': return list(t as Tokens.List, 0, ++lists);
        case 'code': return t.text.split('\n').map((line: string) => new d.Paragraph({ children: [new d.TextRun({ text: line, font: 'Courier New', size: 20 })] }));
        case 'blockquote': return (t.tokens ?? []).flatMap((q) => ('tokens' in q ? [new d.Paragraph({ children: inline(q.tokens, { italics: true }), indent: { left: 480 }, spacing: { after: 160 } })] : []));
        case 'hr': return [new d.Paragraph({ thematicBreak: true })];
        case 'table': {
          const table = t as Tokens.Table;
          return [new d.Table({
            width: { size: 100, type: d.WidthType.PERCENTAGE },
            rows: [table.header, ...table.rows].map((row, i) => new d.TableRow({
              tableHeader: i === 0,
              children: row.map((cell) => new d.TableCell({ children: [new d.Paragraph({ children: inline(cell.tokens, { bold: i === 0 }) })] })),
            })),
          })];
        }
        default: return [new d.Paragraph({ children: inline(('tokens' in t && t.tokens) || [t]), spacing: { after: 160 } })];
      }
    });

  const doc = new d.Document({
    title: c.title,
    numbering: {
      config: [{
        reference: 'numbers',
        levels: [0, 1, 2].map((level) => ({
          level, format: d.LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: d.AlignmentType.START,
          style: { paragraph: { indent: { left: 480 * (level + 1), hanging: 360 } } },
        })),
      }],
    },
    sections: [{ children: blocks(marked.lexer(withSources(c))) }],
  });
  return d.Packer.toBlob(doc);
}

const words = (tokens: Token[] = []): string => tokens.map((t) => ('tokens' in t && t.tokens ? words(t.tokens) : decode('text' in t ? t.text : t.raw))).join('');
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const decode = (s: string) => s.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTITIES[e]);

/** Spreadsheet programs run cells that start with = + - @, so those are quoted as text. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const keys = Object.keys(rows[0]);
  return [keys.join(','), ...rows.map((r) => keys.map((k) => cell(r[k])).join(','))].join('\r\n');
}
