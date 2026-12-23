import { backend, type TextRequest } from '../backend';
import type { Generate } from './tasks';

export interface Price { promptPrice: number; completionPrice: number }

/** The most a request can cost. Three bytes per token is on the safe side for every language. */
export function worstCost(req: Pick<TextRequest, 'messages' | 'maxTokens'>, price: Price): number {
  const bytes = req.messages.reduce((n, m) => n + new TextEncoder().encode(m.content).length, 0);
  return (bytes / 3) * price.promptPrice + req.maxTokens * price.completionPrice;
}

export class OverBudget extends Error {
  constructor() {
    super('The budget is used up.');
  }
}

/**
 * Refuses any call that could go over the limit, counting calls still running at their worst.
 * A call that fails halfway is billed by OpenRouter but not reported here, so it counts at its worst too.
 */
export class Budget {
  spent = 0;
  private held = 0;
  constructor(readonly limit: number, readonly price: Price, private onSpend: (spent: number) => void = () => {}, private projectId: string | null = null) {}

  left = (reserve = 0) => this.limit - this.spent - this.held - reserve;

  generate: Generate = async (req, opts) => {
    const worst = worstCost(req, this.price);
    if (worst > this.left()) throw new OverBudget();
    this.held += worst;
    let cost = worst;
    try {
      const r = await backend.generate({ ...req, projectId: this.projectId }, opts);
      cost = r.cost ?? 0;
      return r;
    } catch (e) {
      // Refused before any text was written: nothing was billed.
      if (['rate_limited', 'network', 'invalid_key', 'no_key', 'model', 'too_long', 'refused'].includes((e as { code?: string }).code ?? '')) cost = 0;
      throw e;
    } finally {
      this.held -= worst;
      this.spent += cost;
      this.onSpend(this.spent);
    }
  };
}
