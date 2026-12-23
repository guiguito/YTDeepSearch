import { marked } from 'marked';

type Kind = 'same' | 'added' | 'removed';
export interface Part { kind: Kind; text: string }
export type Change = Part | { kind: 'edited'; parts: Part[] };

/** Beyond this, comparing word by word is slow and says nothing. */
const MAX_CELLS = 4_000_000;

/** The longest run of things both have in common, in order; the rest was removed or added. */
function compare(a: string[], b: string[]): Part[] {
  const same = (i: number, j: number) => a[i].trim() === b[j].trim();
  if (a.length * b.length > MAX_CELLS) return [...a.map((text) => ({ kind: 'removed' as const, text })), ...b.map((text) => ({ kind: 'added' as const, text }))];
  const w = b.length + 1;
  const common = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) common[i * w + j] = same(i, j) ? common[(i + 1) * w + j + 1] + 1 : Math.max(common[(i + 1) * w + j], common[i * w + j + 1]);
  const out: Part[] = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && same(i, j)) { out.push({ kind: 'same', text: b[j++] }); i++; }
    else if (j === b.length || (i < a.length && common[(i + 1) * w + j] >= common[i * w + j + 1])) out.push({ kind: 'removed', text: a[i++] });
    else out.push({ kind: 'added', text: b[j++] });
  }
  return out;
}

/** Paragraphs, headings, tables, and each item of a list. */
const blocks = (markdown: string) => marked.lexer(markdown).flatMap((t) => (t.type === 'space' ? [] : t.type === 'list' ? t.items.map((i: { raw: string }) => i.raw.trimEnd()) : [t.raw.trimEnd()])) as string[];
/** Words with the space after them. A citation is one word. */
const words = (s: string) => s.match(/(?:\[\d[^\]\n]*\]|[^\s[]+|\[)\s*/g) ?? [];
const joined = (parts: Part[]) => parts.reduce<Part[]>((out, p) => {
  const last = out.at(-1);
  if (last?.kind === p.kind) last.text += p.text;
  else out.push({ ...p });
  return out;
}, []);
/** A table or code cut into words cannot be read. */
const whole = (s: string) => /^\s*(\||```)/.test(s);

/** What happened between two versions, in reading order. */
export function changes(before: string, after: string): Change[] {
  const out: Change[] = [];
  let gone: Part[] = [];
  let come: Part[] = [];
  const settle = () => {
    let next = 0;
    for (const g of gone) {
      // The first new block that is mostly the same words is this one, edited.
      const at = come.findIndex((c, i) => {
        if (i < next || whole(g.text) || whole(c.text)) return false;
        const [a, b] = [words(g.text), words(c.text)];
        return compare(a, b).filter((p) => p.kind === 'same').length >= 0.4 * Math.min(a.length, b.length);
      });
      if (at < 0) { out.push(g); continue; }
      out.push(...come.slice(next, at), { kind: 'edited', parts: joined(compare(words(g.text), words(come[at].text))) });
      next = at + 1;
    }
    out.push(...come.slice(next));
    gone = [];
    come = [];
  };
  for (const p of compare(blocks(before), blocks(after))) {
    if (p.kind === 'removed') gone.push(p);
    else if (p.kind === 'added') come.push(p);
    else { settle(); out.push(p); }
  }
  settle();
  return out;
}
