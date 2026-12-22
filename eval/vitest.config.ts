import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

// Vitest only because it already knows how to run this project's TypeScript.
export default defineConfig({
  root: resolve(import.meta.dirname, '..'),
  resolve: { alias: { '@': resolve(import.meta.dirname, '..') } },
  test: { include: ['eval/*.eval.ts'], testTimeout: 15 * 60_000, hookTimeout: 60_000, reporters: ['verbose'] },
});
