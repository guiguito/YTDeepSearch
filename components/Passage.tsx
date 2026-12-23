'use client';

import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { PASSAGE_PRESETS, type Lines } from '@/lib/ai/edit';
import { Button } from './ui/button';
import { Input } from './ui/input';

/** The smallest pieces of the document that can be changed: a paragraph, a list item, a table. */
const pieces = (body: HTMLElement) => [...body.querySelectorAll<HTMLElement>('[data-lines]')].filter((el) => !el.querySelector('[data-lines]'));

/** Those with some selected text in them. A selection often ends at the very start of the next one. */
function selected(body: HTMLElement): HTMLElement[] {
  const s = getSelection();
  if (!s?.rangeCount || s.isCollapsed) return [];
  const range = s.getRangeAt(0);
  return pieces(body).filter((el) => {
    if (!range.intersectsNode(el)) return false;
    const part = document.createRange();
    part.selectNodeContents(el);
    if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) part.setStart(range.startContainer, range.startOffset);
    if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) part.setEnd(range.endContainer, range.endOffset);
    return part.toString().trim() !== '';
  });
}

/** Select some text, and change only that. Sits in a positioned box around `body`. */
export function Passage({ body, onChange }: { body: RefObject<HTMLDivElement | null>; onChange: (lines: Lines, change: string, label: string) => void }) {
  const [picked, setPicked] = useState<(Lines & { top: number }) | null>(null);
  const [text, setText] = useState('');
  const box = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const el = body.current;
    if (!el) return;
    const mark = (on: HTMLElement[]) => pieces(el).forEach((p) => p.toggleAttribute('data-picked', on.includes(p)));
    const look = (e: Event) => {
      if (box.current?.contains(e.target as Node)) return;
      if (e instanceof KeyboardEvent && e.key === 'Escape') getSelection()?.removeAllRanges();
      // The browser drops the old selection only after the click.
      setTimeout(() => {
        const on = selected(el);
        mark(on);
        if (!on.length) return setPicked(null);
        const lines = on.map((p) => p.dataset.lines!.split('-').map(Number));
        setPicked({ from: Math.min(...lines.map((l) => l[0])), to: Math.max(...lines.map((l) => l[1])), top: on.at(-1)!.getBoundingClientRect().bottom - el.getBoundingClientRect().top + el.offsetTop + 8 });
      });
    };
    document.addEventListener('pointerup', look);
    document.addEventListener('keyup', look);
    return () => { mark([]); document.removeEventListener('pointerup', look); document.removeEventListener('keyup', look); };
  }, [body]);

  if (!picked) return null;
  const go = (change: string, label = change) => {
    getSelection()?.removeAllRanges();
    onChange({ from: picked.from, to: picked.to }, change, label);
  };
  return (
    <form
      ref={box} aria-label="Change this passage" style={{ top: picked.top }}
      onSubmit={(e: FormEvent) => { e.preventDefault(); if (text.trim()) go(text.trim()); }}
      className="no-print absolute left-0 z-10 flex w-[min(36rem,100%)] items-center gap-1.5 rounded-lg border bg-popover p-1.5 shadow-lg"
    >
      {PASSAGE_PRESETS.map((p) => <Button key={p.label} type="button" size="sm" variant="ghost" className="px-2.5" onClick={() => go(p.change, p.label)}>{p.label}</Button>)}
      {/* Not focused by itself: the text may have been selected to be copied. */}
      <Input aria-label="What to change in this passage" placeholder="Or say what to change" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className="h-8 min-w-0 flex-1 bg-background" />
      <Button type="submit" size="sm" disabled={!text.trim()}>Change</Button>
    </form>
  );
}
