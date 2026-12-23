import { expect, test } from 'vitest';
import { plain } from '@/lib/citations';
import { opening, outline } from '@/lib/export';

test('plain text keeps the words and drops citations and Markdown', () => {
  expect(plain('# Title\n\nFeed it **daily** [1 @ 2:05][1, 2 @ 15:30]. *Really* [2], see [this](https://a.b).\n\n#sourdough #bread'))
    .toBe('Title\n\nFeed it daily. Really, see this.\n\n#sourdough #bread');
  expect(plain('snake_case_name, 2 * 3 * 4 and `code`')).toBe('snake_case_name, 2 * 3 * 4 and code');
  expect(plain('- one\n- two')).toBe('- one\n- two');
});

test('an opening leaves out headings, tables and a citation cut in half', () => {
  expect(opening('# Bread\n\nFlour.\n\n## Why\n\n| a | b |\n| --- | --- |\n\nIt rises [1 @ 2:05]. It bakes [1 @ 2')).toBe('Flour.\nIt rises. It bakes');
  expect(opening('Short post\n\n#bread')).toBe('Short post\n#bread');
});

test('an outline holds the main sections only', () => {
  expect(outline('# T\n\n## One [1 @ 2:05]\n\n### Deep\n\n```\n## code\n```\n\n## **Two**\n')).toEqual(['One', 'Two']);
});
