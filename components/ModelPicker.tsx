'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useApp } from '@/lib/app';
import { backend } from '@/lib/backend';
import { compact, perMillion, usd } from '@/lib/format';
import { arrange, shortModel } from '@/lib/models';
import type { Model } from '@/types';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Notice } from './ui/misc';

/** Image prices need one request per model, so they are fetched only for models on screen. */
function ImagePrice({ id }: { id: string }) {
  const [price, setPrice] = useState<number | null | undefined>();
  useEffect(() => {
    let on = true;
    backend.imagePrice(id).then((p) => on && setPrice(p), () => on && setPrice(null));
    return () => { on = false; };
  }, [id]);
  return <>{price === undefined ? '' : price === null ? 'Priced by size' : `From ${usd(price)} per image`}</>;
}
export function Price({ model }: { model: Model }) {
  if (model.kind === 'image') return <ImagePrice id={model.id} />;
  return <>{perMillion(model.promptPrice)} in, {perMillion(model.completionPrice)} out per million tokens</>;
}

const SHOWN = 60;

export function ModelPicker({ kind, label }: { kind: Model['kind']; label: string }) {
  const { models, modelsError, loadModels, save, textModel, imageModel, textModelId, imageModelId } = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const id = kind === 'text' ? textModelId : imageModelId;
  const model = kind === 'text' ? textModel : imageModel;
  const { recommended, others } = useMemo(() => arrange(models, kind, query), [models, kind, query]);

  const pick = async (m: Model) => {
    await save(kind === 'text' ? { textModel: m.id } : { imageModel: m.id });
    setOpen(false);
    setQuery('');
  };
  const row = (m: Model) => (
    <li key={m.id}>
      <button
        type="button"
        onClick={() => void pick(m)}
        aria-current={m.id === id}
        className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-accent', m.id === id && 'bg-accent')}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{m.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {(kind === 'text' || recommended.includes(m)) && <Price model={m} />}
            {kind === 'text' && `, reads ${compact(m.context)} tokens`}
            {kind === 'image' && !recommended.includes(m) && m.id}
          </span>
        </span>
        {m.id === id && <Check className="size-4 text-primary" aria-label="Selected" />}
      </button>
    </li>
  );

  return (
    <div>
      <p className="mb-1.5 font-medium" id={`${kind}-model`}>{label}</p>
      <button
        type="button"
        aria-describedby={`${kind}-model`}
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-md border border-input px-3 py-2 text-left hover:bg-accent"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{model?.name ?? shortModel(id)}</span>
          <span className="block truncate text-xs text-muted-foreground">{model ? <Price model={model} /> : models.length ? 'No longer listed by OpenRouter' : id}</span>
        </span>
        <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[80vh] flex-col sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>Any model on OpenRouter works. Prices come from OpenRouter.</DialogDescription>
          </DialogHeader>
          <Input autoFocus placeholder="Search models" aria-label="Search models" value={query} onChange={(e) => setQuery(e.target.value)} />
          {modelsError && !models.length && <Notice tone="error" action={<Button size="sm" variant="outline" onClick={() => void loadModels(true)}>Retry</Button>}>{modelsError}</Notice>}
          <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2">
            {recommended.length > 0 && <><h3 className="px-3 pb-1 text-xs text-muted-foreground">Recommended</h3><ul className="mb-4">{recommended.map(row)}</ul></>}
            {others.length > 0 && <><h3 className="px-3 pb-1 text-xs text-muted-foreground">All models, newest first</h3><ul>{others.slice(0, SHOWN).map(row)}</ul></>}
            {others.length > SHOWN && <p className="px-3 py-2 text-xs text-muted-foreground">{others.length - SHOWN} more. Search to narrow the list.</p>}
            {models.length > 0 && !recommended.length && !others.length && <p className="px-3 py-6 text-center text-muted-foreground">No model matches “{query}”.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
