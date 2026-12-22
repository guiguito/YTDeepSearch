import type { Model } from '@/types';

export const DEFAULT_TEXT_MODEL = 'mistralai/mistral-5-flash';
export const DEFAULT_IMAGE_MODEL = 'black-forest-labs/flux-3-image-klein';
export const RECOMMENDED: Record<Model['kind'], string[]> = {
  text: [DEFAULT_TEXT_MODEL, 'deepseek/deepseek-v4.1-flash-1214'],
  image: [DEFAULT_IMAGE_MODEL],
};

/** Recommended first in their fixed order, then the rest newest first, all filtered by `query`. */
export function arrange(models: Model[], kind: Model['kind'], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = models.filter((m) => m.kind === kind && words.every((w) => `${m.id} ${m.name}`.toLowerCase().includes(w)));
  const recommended = RECOMMENDED[kind].flatMap((id) => hits.find((m) => m.id === id) ?? []);
  const others = hits.filter((m) => !recommended.includes(m)).sort((a, b) => b.created - a.created);
  return { recommended, others };
}
/** "Mistral: Mistral 5 Flash" -> "Mistral 5 Flash" */
export const modelName = (m: Pick<Model, 'name'>) => m.name.replace(/^[^:]+: /, '');
/** "mistralai/mistral-5-flash" -> "mistral-5-flash" */
export const shortModel = (id: string) => id.split('/').pop() ?? id;
