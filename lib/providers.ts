import type { CliStatus, CliTool, Settings } from '@/types';

/** Command-line tools the user may already have. The app runs them; how they are signed in is between them and the user. */
export interface Cli {
  name: string;
  logo: string;
  company: string;
  /** What it counts in. */
  plan: string;
  install: { unix: string; windows: string };
  signIn: string;
  terms: string;
  /** A rule that touches this very use. */
  caution?: string;
  /** Suggested in the model field. */
  models: string[];
  /** What it uses when no model is given. */
  usual: string;
}
export const CLIS: Record<CliTool, Cli> = {
  claude: {
    name: 'Claude Code', logo: '/brands/claude-code.svg', company: 'Anthropic', plan: 'Claude plan', signIn: 'claude auth login', terms: 'https://code.claude.com/docs/en/legal-and-compliance',
    install: { unix: 'curl -fsSL https://claude.ai/install.sh | bash', windows: 'irm https://claude.ai/install.ps1 | iex' }, models: ['sonnet', 'opus', 'haiku'], usual: 'sonnet',
  },
  codex: {
    name: 'Codex', logo: '/brands/codex.svg', company: 'OpenAI', plan: 'ChatGPT plan', signIn: 'codex login', terms: 'https://openai.com/policies/terms-of-use/',
    install: { unix: 'npm install -g @openai/codex', windows: 'npm install -g @openai/codex' }, models: [], usual: 'the one Codex picks',
  },
  vibe: {
    name: 'Vibe', logo: '/brands/mistral.svg', company: 'Mistral AI', plan: 'Mistral plan', signIn: 'vibe --setup', terms: 'https://legal.mistral.ai/terms',
    install: { unix: 'curl -LsSf https://mistral.ai/vibe/install.sh | bash', windows: 'uv tool install mistral-vibe' }, models: [], usual: 'the one chosen in Vibe',
  },
  antigravity: {
    name: 'Antigravity', logo: '/brands/antigravity.svg', company: 'Google', plan: 'Google AI plan', signIn: 'agy login', terms: 'https://antigravity.google/terms',
    install: { unix: 'curl -fsSL https://antigravity.google/cli/install.sh | bash', windows: 'irm https://antigravity.google/cli/install.ps1 | iex' }, models: ['gemini-4-neon-low', 'gemini-4-carbon-low'], usual: 'the one chosen in Antigravity',
    caution: 'Google lets other programs run this command, but not use it as a “raw model proxy”, which may be how it sees this. It can suspend your access to Antigravity, though not your Google account.',
  },
};
export const TOOLS = Object.keys(CLIS) as CliTool[];
export const toolOf = (s: Settings): CliTool | null => (s.provider && s.provider !== 'openrouter' && s.provider in CLIS ? s.provider : null);
/** Vibe has no way to tell whether it is signed in, so only a clear no counts. */
export const usable = (s: CliStatus) => s.found && s.signedIn !== false;
const NAMES = new Set(Object.values(CLIS).map((c) => c.name));
/** For a call in Usage: whether it counted in a plan rather than costing money here. */
export const inPlan = (provider: string | null) => !!provider && NAMES.has(provider);
