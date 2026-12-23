'use client';

import { useEffect, useId, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { Search } from 'lucide-react';
import { backend } from '@/lib/backend';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';

export const isVideoLink = (s: string) => /^(https?:\/\/)?((www|m|music)\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(s.trim());

/** A playlist, a channel or an @handle. */
export const isListLink = (s: string) => /^@[\p{L}\p{N}._-]+$/u.test(s.trim()) || (isVideoLink(s) && /youtube\.com\/(playlist\?|@|channel\/|c\/|user\/)/i.test(s));

interface Props {
  label: string;
  placeholder: string;
  action: string;
  onSearch: (text: string) => void;
  large?: boolean;
  disabled?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Something else to do with the same words, even none. */
  other?: { label: string; onClick: (text: string) => void };
}

/** Search field with YouTube's own suggestions. Also takes video, playlist and channel links. */
export function SearchBox({ label, placeholder, action, onSearch, large, disabled, inputRef, other }: Props) {
  const id = useId();
  const [text, setText] = useState('');
  const [found, setFound] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const q = text.trim();
    if (!open || q.length < 2 || isVideoLink(q) || isListLink(q)) return;
    let on = true;
    const timer = setTimeout(() => backend.suggest(q).then((s) => { if (on) { setFound(s); setActive(-1); } }, () => {}), 180);
    return () => { on = false; clearTimeout(timer); };
  }, [text, open]);

  const go = (value: string) => {
    if (!value.trim() || disabled) return;
    setOpen(false);
    setFound([]);
    setText('');
    onSearch(value.trim());
  };
  const shown = open && text.trim().length > 1 && found.length > 0;
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(false);
    if (!shown || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    const step = e.key === 'ArrowDown' ? 1 : -1;
    // -1 is the text as typed.
    setActive((a) => ((a + 1 + step + found.length + 1) % (found.length + 1)) - 1);
  };
  return (
    <form role="search" className="flex gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); go(active >= 0 && shown ? found[active] : text); }}>
      <div className="relative min-w-0 flex-1">
        <Search className={cn('pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground', large ? 'size-5' : 'size-4')} aria-hidden />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          maxLength={300}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className={cn('w-full rounded-md border border-input bg-background focus-visible:outline-offset-0', large ? 'h-12 pr-4 pl-11 text-base' : 'h-9 pr-3 pl-9')}
        />
        {shown && (
          <ul id={`${id}-list`} role="listbox" aria-label="Suggestions" className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border bg-popover p-1 shadow-lg">
            {found.map((s, i) => (
              <li
                key={s}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                // mousedown, because blur closes the list before a click lands.
                onMouseDown={(e) => { e.preventDefault(); go(s); }}
                className={cn('cursor-pointer rounded-sm px-3 py-1.5 hover:bg-accent', i === active && 'bg-accent')}
              >
                {s}
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button type="submit" disabled={disabled || !text.trim()} className={large ? 'h-12 px-6 text-base' : undefined}>{action}</Button>
      {other && <Button type="button" variant="outline" disabled={disabled} className={large ? 'h-12 px-5 text-base' : undefined} onClick={() => other.onClick(text.trim())}>{other.label}</Button>}
    </form>
  );
}
