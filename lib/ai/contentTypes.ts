export type Category = 'social' | 'article' | 'report';
export interface ContentType {
  id: string;
  name: string;
  description: string;
  category: Category | 'academic';
}

export const CONTENT_TYPES: ContentType[] = [
  { id: 'comprehensive-report', name: 'Report', description: 'Everything the videos cover, organised by theme', category: 'report' },
  { id: 'comparison-analysis', name: 'Comparison', description: 'Where the videos agree and disagree', category: 'report' },
  { id: 'executive-summary', name: 'Executive summary', description: 'One page for someone deciding', category: 'academic' },
  { id: 'research-summary', name: 'Research summary', description: 'Formal, every claim attributed', category: 'academic' },
  { id: 'blog-post', name: 'Blog post', description: 'An article of 800 to 1,500 words', category: 'article' },
  { id: 'tutorial', name: 'Tutorial', description: 'Step-by-step instructions', category: 'article' },
  { id: 'news-article', name: 'News article', description: 'Journalistic, most important first', category: 'article' },
  { id: 'twitter-thread', name: 'X thread', description: 'Numbered posts of up to 280 characters', category: 'social' },
  { id: 'linkedin-post', name: 'LinkedIn post', description: 'A professional post with one clear point', category: 'social' },
  { id: 'instagram-caption', name: 'Instagram caption', description: 'A short caption with hashtags', category: 'social' },
];

export const CATEGORIES: { label: string; types: ContentType[] }[] = [
  { label: 'Reports', types: CONTENT_TYPES.filter((t) => t.category === 'report' || t.category === 'academic') },
  { label: 'Articles', types: CONTENT_TYPES.filter((t) => t.category === 'article') },
  { label: 'Social posts', types: CONTENT_TYPES.filter((t) => t.category === 'social') },
];

export const contentType = (id: string) => CONTENT_TYPES.find((t) => t.id === id);
/** Documents the app writes outside a project's Write screen. */
const OTHER_NAMES: Record<string, string> = { 'deep-research': 'Deep research', brief: 'Brief', 'library-answer': 'Library answer', answer: 'Answer', assistant: 'Written by an assistant' };
export const typeName = (id: string) => contentType(id)?.name ?? OTHER_NAMES[id] ?? 'Document';

export const FORMAT_RULES: Record<ContentType['category'], string> = {
  social: 'Hook in the first line. Short lines, one idea each. Plain language, no hashtags unless the format is Instagram. For a thread: number the posts, each ≤280 chars, last post sums up and names the sources. Do not use headings.',
  article: 'Compelling title, then a 2-sentence lede that states the payoff. H2 sections, short paragraphs, concrete examples from the videos. Close with a takeaway section. Target the length in the format description.',
  academic: 'Formal register, third person. Title, abstract (≤150 words), then structured sections. Attribute every claim to a source. No rhetorical questions, no marketing tone.',
  report: 'Executive Summary (2-3 paragraphs), Key Concepts, Detailed Insights per source, Synthesis (agreements, contradictions, gaps), Practical Takeaways. Do not add a list of sources: the app shows one.',
};
