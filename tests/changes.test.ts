import { expect, test } from 'vitest';
import { linesOf, replaceLines, unfenced } from '@/lib/ai/edit';
import { changes } from '@/lib/changes';

const kinds = (a: string, b: string) => changes(a, b).map((c) => c.kind);

test('an edited paragraph is shown word by word, and the rest is left alone', () => {
  const out = changes('# T\n\nFeed the starter every day [1 @ 2:05].\n\nBake it.', '# T\n\nFeed the starter twice a day [1 @ 2:05].\n\nBake it.');
  expect(out.map((c) => c.kind)).toEqual(['same', 'edited', 'same']);
  const [, e] = out;
  expect(e.kind === 'edited' && e.parts.map((p) => [p.kind, p.text.trim()])).toEqual([['same', 'Feed the starter'], ['removed', 'every'], ['added', 'twice a'], ['same', 'day [1 @ 2:05].']]);
});

test('blocks that come and go keep their place', () => {
  expect(kinds('One thing here.\n\nLast words.', 'One thing here.\n\nSomething entirely new.\n\nLast words.')).toEqual(['same', 'added', 'same']);
  expect(kinds('- flour\n- water\n- salt', '- flour\n- salt')).toEqual(['same', 'removed', 'same']);
  // Cut into words, a table cannot be read.
  expect(kinds('| a | b |\n| --- | --- |\n| 1 | 2 |', '| a | b |\n| --- | --- |\n| 1 | 3 |')).toEqual(['removed', 'added']);
  expect(kinds('Same.', 'Same.')).toEqual(['same']);
});

test('nothing is lost: both versions can be read back from the changes', () => {
  const a = 'Alpha beta gamma.\n\nDelta epsilon.\n\n- one\n- two two\n\nThe end is near.';
  const b = 'Delta epsilon zeta.\n\n- one\n- two three\n- four\n\nAlpha beta.\n\nThe end is here.';
  const read = (not: string) => changes(a, b).flatMap((c) => (c.kind === 'edited' ? [c.parts.filter((p) => p.kind !== not).map((p) => p.text).join('')] : c.kind === not ? [] : [c.text])).join(' ').replace(/\s+/g, ' ');
  expect(read('added')).toBe(a.replace(/\s+/g, ' '));
  expect(read('removed')).toBe(b.replace(/\s+/g, ' '));
});

test('only the chosen lines are replaced', () => {
  const text = '# T\n\n- a\n- b\n- c\n\nEnd';
  expect(linesOf(text, { from: 4, to: 4 })).toBe('- b');
  expect(replaceLines(text, { from: 4, to: 4 }, '- B\n- B2')).toBe('# T\n\n- a\n- B\n- B2\n- c\n\nEnd');
  expect(unfenced('```markdown\n- b\n```')).toBe('- b');
  expect(unfenced('Use `x`\n')).toBe('Use `x`');
});
