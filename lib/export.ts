import { marked, type Token, type Tokens } from 'marked';
import type { Content } from '@/types';
import { backend } from './backend';
import { videoUrl } from './citations';

export const fileName = (title: string) => title.replace(/[/\\:*?"<>|\n]+/g, '-').trim().slice(0, 80) || 'document';

/** The document's own first heading, without its markdown. */
export const firstHeading = (markdown: string) =>
  /^\s*#\s+(.+)/.exec(markdown)?.[1].replace(/\[\d[^\]]*\]|[*_`#]/g, '').trim().slice(0, 200) ?? '';

/** Inline [n @ m:ss] citations mean nothing outside the app without this list. */
export function withSources({ content, sources }: Pick<Content, 'content' | 'sources'>): string {
  if (!sources.length) return content;
  return `${content.trimEnd()}\n\n## Sources\n\n${sources.map((s, i) => `${i + 1}. [${s.title}](${videoUrl(s.videoId)}) by ${s.channelName}`).join('\n')}\n`;
}

export const exportMarkdown = (c: Content) =>
  backend.saveFile(`${fileName(c.title)}.md`, new Blob([withSources(c)], { type: 'text/markdown' }));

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
        case 'link': return [new d.ExternalHyperlink({ link: t.href, children: [new d.TextRun({ ...style, text: decode(t.text), style: 'Hyperlink' })] })];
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
