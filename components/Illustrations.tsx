'use client';

import { useState } from 'react';
import { Download, ImagePlus, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Content } from '@/types';
import { imagePrompt } from '@/lib/ai/tasks';
import { useApp } from '@/lib/app';
import { backend, errorMessage } from '@/lib/backend';
import { fileName } from '@/lib/export';
import { modelName, shortModel } from '@/lib/models';
import { Price } from './ModelPicker';
import { Button } from './ui/button';
import { ConfirmDialog } from './ui/confirm-dialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Busy, Field, Notice, Select } from './ui/misc';
import { Textarea } from './ui/textarea';

export function Illustrations({ content, onChange }: { content: Content; onChange: () => Promise<void> }) {
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const { key } = useApp();
  const act = async (work: Promise<unknown>) => {
    try {
      await work;
      await onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  return (
    <section className="no-print mt-12 max-w-[72ch] border-t pt-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base">Illustrations</h2>
        <Button variant="outline" size="sm" disabled={!key.present} onClick={() => setCreating(true)}><ImagePlus />New illustration</Button>
      </div>
      {content.images.length === 0 ? (
        <p className="text-muted-foreground">None yet. The first one becomes the cover.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4">
          {content.images.map((img) => (
            <li key={img.id}>
              <img src={backend.imageUrl(img)} alt={img.prompt} title={img.prompt} className="aspect-video w-full rounded-md bg-muted object-cover" />
              <div className="mt-1.5 flex items-center gap-1">
                {img.id === content.coverId ? <span className="flex-1 px-2 text-xs font-medium">Cover</span> : (
                  <span className="flex-1"><Button size="sm" variant="ghost" onClick={() => void act(backend.setCover(content.id, img.id))}>Use as cover</Button></span>
                )}
                <Button size="icon" variant="ghost" aria-label="Save image" onClick={() => void act(backend.exportImage(img.id, fileName(content.title)).then((ok) => ok && toast.success('Image saved')))}><Download /></Button>
                <Button size="icon" variant="ghost" aria-label="Delete image" onClick={() => setDeleting(img.id)}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Create open={creating} onClose={() => setCreating(false)} content={content} onCreated={onChange} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this illustration?"
        description="The image file is removed from this computer."
        confirmLabel="Delete"
        onConfirm={() => act(backend.deleteImage(deleting!))}
      />
    </section>
  );
}

function Create({ open, onClose, content, onCreated }: { open: boolean; onClose: () => void; content: Content; onCreated: () => Promise<void> }) {
  const { imageModel, imageModelId, refreshCost } = useApp();
  const [prompt, setPrompt] = useState('');
  const [aspect, setAspect] = useState('');
  const [busy, setBusy] = useState<'prompt' | 'image' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ratios = imageModel?.aspectRatios ?? [];
  // Only sent when the model offers it: others reject the request.
  const chosen = ratios.includes(aspect) ? aspect : ratios.includes('16:9') ? '16:9' : ratios[0];

  const run = async (what: 'prompt' | 'image', work: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(null);
    void refreshCost();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New illustration</DialogTitle>
          <DialogDescription>{imageModel ? modelName(imageModel) : shortModel(imageModelId)}. {imageModel && <Price model={imageModel} />}</DialogDescription>
        </DialogHeader>
        <Field label="What the image should show" htmlFor="image-prompt">
          <Textarea id="image-prompt" rows={6} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="A subject, a setting, a style" />
        </Field>
        <div className="flex items-end justify-between gap-3">
          <Button variant="outline" disabled={!!busy} onClick={() => void run('prompt', async () => setPrompt(await imagePrompt(content.content, content.projectId)))}>
            {busy === 'prompt' ? <Loader2 className="animate-spin" /> : <Sparkles />}Describe it for me
          </Button>
          {ratios.length > 0 && (
            <label className="flex items-center gap-2">Shape
              <Select value={chosen} onChange={(e) => setAspect(e.target.value)}>{ratios.map((r) => <option key={r}>{r}</option>)}</Select>
            </label>
          )}
        </div>
        {error && <Notice tone="error">{error}</Notice>}
        {busy === 'image' && <Busy>Drawing. This can take up to a minute.</Busy>}
        <div className="flex justify-end">
          <Button disabled={!!busy || !prompt.trim()} onClick={() => void run('image', async () => {
            await backend.generateImage(content.id, prompt.trim(), chosen);
            await onCreated();
            onClose();
          })}>Create illustration</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
