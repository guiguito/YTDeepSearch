/** Every complete {...} object, for answers cut off part-way. Handles nesting and braces inside strings. */
function objects(text: string): unknown[] {
  const out: unknown[] = [];
  let depth = 0;
  let start = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = depth > 0;
    else if (c === '{') {
      if (depth++ === 0) start = i;
    } else if (c === '}' && depth > 0 && --depth === 0) {
      try {
        out.push(JSON.parse(text.slice(start, i + 1)));
      } catch {
        // Not JSON after all: skip it.
      }
    }
  }
  return out;
}

/** The items of a JSON list, wherever the model put it: bare, fenced, wrapped in prose, or truncated. */
export function parseList<T>(text: string, isItem: (x: Partial<T>) => boolean): T[] {
  // Dropping everything before the list also unwraps {"queries": [...]}.
  const list = text.slice(Math.max(0, text.indexOf('[')));
  const items = objects(list).filter((x): x is T => isItem(x as Partial<T>));
  if (!items.length) throw new Error('The model answered in an unexpected format. Try again or pick another model.');
  return items;
}
