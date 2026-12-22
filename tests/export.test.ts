import { expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { firstHeading, fileName, toCsv, toDocx, withSources } from '@/lib/export';
import { clock, parseDuration, perMillion, usd } from '@/lib/format';
import type { Content } from '@/types';

const doc = {
  title: 'T',
  content: '# Héllo & 日本\n\nSome **bold** and *it* [link](https://a.b).\n\n1. one\n2. two\n   - nested\n\n| a | b |\n|---|---|\n| x | y |\n\n```\ncode\n```\n> quote',
  sources: [{ videoId: 'v', title: 'Vid', channelName: 'Chan', url: '', duration: '1:00' }],
} as unknown as Content;

it('appends a source list only when there are sources', () => {
  expect(withSources(doc)).toMatch(/## Sources\n\n1\. \[Vid\]\(https:\/\/www\.youtube\.com\/watch\?v=v\) by Chan\n$/);
  expect(withSources({ content: 'x', sources: [] })).toBe('x');
});

it('writes a real Word document with structure', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'yds-')), 'x.docx');
  writeFileSync(path, Buffer.from(await (await toDocx(doc)).arrayBuffer()));
  const xml = execFileSync('unzip', ['-p', path, 'word/document.xml']).toString();
  for (const part of ['Héllo &amp; 日本', 'Heading1', '<w:b/>', '<w:tbl>', '<w:numPr>', 'nested', 'code', 'quote', 'Vid']) expect(xml).toContain(part);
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
