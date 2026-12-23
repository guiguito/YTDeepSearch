/** What was typed fits when every word of it appears somewhere, in any order. */
export function fits(typed: string, ...texts: (string | undefined)[]): boolean {
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const text = plain(texts.filter(Boolean).join(' '));
  return plain(typed).split(/\s+/).every((w) => text.includes(w));
}

/** A half-minute passage, starting a few words before the first match so the match is in view. */
export function snippet(text: string): string {
  const mark = text.indexOf('\u0002');
  if (mark < 30) return text;
  const from = text.lastIndexOf(' ', mark - 20);
  return from < 0 ? text : `…${text.slice(from + 1)}`;
}
