import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { documentNote, firstHeading, fileName, highlightNotes, highlightsMarkdown, toCsv, toDocx, toHtml, toPage, withSources } from '@/lib/export';
import { clock, parseDuration, perMillion, usd } from '@/lib/format';
import type { Content, Highlight } from '@/types';

const doc = {
  title: 'T',
  content: '# Héllo & 日本\n\nSome **bold** and *it* [link](https://a.b).\n\n1. one\n2. two\n   - nested\n\n| a | b |\n|---|---|\n| x | y |\n\n```\ncode\n```\n> quote [1 @ 0:30]',
  sources: [{ videoId: 'v', title: 'Vid', channelName: 'Chan', url: '', duration: '1:00' }],
} as unknown as Content;

it('appends a source list only when there are sources', () => {
  expect(withSources(doc)).toMatch(/## Sources\n\n1\. \[Vid\]\(https:\/\/www\.youtube\.com\/watch\?v=v\) by Chan\n$/);
  expect(withSources({ content: 'x', sources: [] })).toBe('x');
});

it('turns citations into links to the second, and leaves invented ones alone', () => {
  const s = withSources({ content: 'Yes [1 @ 0:30]. No [2 @ 0:10], [1 @ 9:00]. `[1 @ 0:30]`', sources: [{ ...doc.sources[0], title: '[4K] A * B' }] });
  expect(s).toContain('Yes [\\[1 @ 0:30\\]](https://www.youtube.com/watch?v=v&t=30s). No [2 @ 0:10], [1 @ 9:00]. `[1 @ 0:30]`');
  expect(s).toContain('1. [\\[4K\\] A \\* B](https://www.youtube.com/watch?v=v)');
  expect(toHtml(s)).toContain('<a href="https://www.youtube.com/watch?v=v&#38;t=30s">[1 @ 0:30]</a>');
});

describe('a web page', () => {
  const page = (content: string, more = {}) => toPage({ ...doc, title: 'A <b> & "c"', content }, more);
  it('marks citations that did not hold up, by their place in the text', () => {
    const html = page('One [1 @ 0:10]. Two [1 @ 0:20].', { verdicts: [{ verdict: 'yes', reason: '' }, { verdict: 'no', reason: 'Says "the" opposite' }] });
    expect(html).toContain('<a class="cite" title="Vid" href="https://www.youtube.com/watch?v=v&#38;t=10s"><span>[</span>1 @ 0:10<span>]</span></a>');
    expect(html).toContain('<a class="cite weak" title="Says &#34;the&#34; opposite"');
    expect(html).toContain('may not hold up');
    expect(page('One [1 @ 0:10].')).not.toContain('may not hold up');
  });
  it('runs and loads nothing a document could smuggle in', () => {
    const html = page('<script>alert(1)</script>\n\nHi <img src=x onerror=alert(1)> [x](javascript:alert(1)) [y](data:text/html,1) ![pic](https://evil.example/p.png) `<i>`\n\n<iframe src="//evil.example">');
    expect(html).not.toMatch(/<(script|iframe|img|i)[ >]/);
    expect(html).not.toMatch(/href="(javascript|data)/);
    expect(html).not.toContain('evil.example/p.png');
    expect(html).toContain('<title>A &#60;b&#62; &#38; &#34;c&#34;</title>');
    expect(html).toContain("default-src 'none'");
  });
  it('has one title', () => {
    expect(page('# Mine').match(/<h1/g)).toHaveLength(1);
    expect(page('Text').match(/<h1/g)).toHaveLength(1);
  });
});

it('writes notes that other apps understand', () => {
  const h = (id: string, start: number, text: string, note = '') => ({ id, videoId: id, start, text, note, video: { id, title: `Video ${id}`, channelName: 'C' } }) as unknown as Highlight;
  const all = [h('a', 90.4, 'later'), h('b', 5, 'other'), h('a', 10, 'first [sic]', 'my\nnote')];
  const [a, b] = highlightNotes(all);
  expect(b.key).toBe('highlights:b');
  expect(a.text).toContain('- [0:10](https://www.youtube.com/watch?v=a&t=10s) first \\[sic\\]\n  - Note: my note\n- [1:30](https://www.youtube.com/watch?v=a&t=90s) later\n');
  expect(highlightsMarkdown(all).match(/^## /gm)).toHaveLength(2);
  expect(documentNote({ ...doc, id: 'x', title: 'He said: "no"', createdAt: Date.UTC(2026, 11, 22, 12) }).text).toMatch(/^---\ntitle: "He said: \\"no\\""\ncreated: 2026-12-22\nvideos:\n {2}- https:\/\/www\.youtube\.com\/watch\?v=v\n---\n\n# Héllo/);
});

it('writes a real Word document with structure', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'yds-')), 'x.docx');
  writeFileSync(path, Buffer.from(await (await toDocx(doc)).arrayBuffer()));
  const xml = execFileSync('unzip', ['-p', path, 'word/document.xml']).toString();
  for (const part of ['Héllo &amp; 日本', 'Heading1', '<w:b/>', '<w:tbl>', '<w:numPr>', 'nested', 'code', 'quote', 'Vid', '[1 @ 0:30]', 'w:hyperlink']) expect(xml).toContain(part);
  expect(xml).not.toContain('**');
});

it('escapes CSV, including formulas', () => {
  expect(toCsv([{ a: 'x,"y"', b: -1, c: '=SUM(A1)', d: null }])).toBe('a,b,c,d\r\n"x,""y""",-1,\'=SUM(A1),');
  expect(toCsv([])).toBe('');
});

it('formats money, time and names', () => {
  expect([0, 0.00002232, 0.0045, 0.0142, 0.5, 12.345, 1234.5].map(usd)).toEqual(['$0.00', '$0.000022', '$0.0045', '$0.014', '$0.50', '$12.35', '$1,234.50']);
  expect(perMillion(0.000000084)).toBe('$0.084');
  expect(perMillion(0)).toBe('Free');
  expect([clock(754), clock(3723), clock(-5)]).toEqual(['12:34', '1:02:03', '0:00']);
  expect(parseDuration('1:02:03')).toBe(3723);
  expect(fileName('a/b: c?')).toBe('a-b- c-');
});

it('takes a document title from its first heading only', () => {
  expect(firstHeading('\n# **Alpha** and `beta` [1 @ 1:00]\n\nText')).toBe('Alpha and beta');
  expect(firstHeading('1/ A post\n\n# Later')).toBe('');
});
