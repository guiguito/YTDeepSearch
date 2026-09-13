export interface ContentType {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: 'social' | 'article' | 'academic' | 'report';
}

export const CONTENT_TYPES: ContentType[] = [
  // Social Media Posts
  {
    id: 'twitter-thread',
    name: 'Twitter/X Thread',
    description: 'Engaging thread with key insights (280 chars per tweet)',
    icon: '𝕏',
    category: 'social',
  },
  {
    id: 'linkedin-post',
    name: 'LinkedIn Post',
    description: 'Professional post for LinkedIn audience',
    icon: '💼',
    category: 'social',
  },
  {
    id: 'instagram-caption',
    name: 'Instagram Caption',
    description: 'Visual-friendly caption with hashtags',
    icon: '📸',
    category: 'social',
  },
  
  // Articles & Blog Posts
  {
    id: 'blog-post',
    name: 'Blog Post',
    description: 'Comprehensive blog article (800-1500 words)',
    icon: '📝',
    category: 'article',
  },
  {
    id: 'news-article',
    name: 'News Article',
    description: 'Journalistic article for news publication',
    icon: '📰',
    category: 'article',
  },
  {
    id: 'tutorial',
    name: 'Tutorial/How-To',
    description: 'Step-by-step guide or tutorial',
    icon: '🎓',
    category: 'article',
  },
  
  // Academic & Reports
  {
    id: 'research-summary',
    name: 'Research Summary',
    description: 'Academic-style research summary',
    icon: '🔬',
    category: 'academic',
  },
  {
    id: 'executive-summary',
    name: 'Executive Summary',
    description: 'Brief overview for decision-makers',
    icon: '📊',
    category: 'academic',
  },
  {
    id: 'comprehensive-report',
    name: 'Comprehensive Report',
    description: 'Detailed report covering all topics with video sources',
    icon: '📚',
    category: 'report',
  },
  {
    id: 'comparison-analysis',
    name: 'Comparison Analysis',
    description: 'Compare different viewpoints from videos',
    icon: '⚖️',
    category: 'report',
  },
];

export function getContentTypesByCategory(category: string): ContentType[] {
  return CONTENT_TYPES.filter(ct => ct.category === category);
}

export function getContentTypeById(id: string): ContentType | undefined {
  return CONTENT_TYPES.find(ct => ct.id === id);
}

export function suggestContentTypes(
  topic: string,
  videoCount: number
): ContentType[] {
  // Always suggest comprehensive report
  const suggestions: ContentType[] = [
    CONTENT_TYPES.find(ct => ct.id === 'comprehensive-report')!,
  ];

  // Suggest based on video count
  if (videoCount >= 3) {
    suggestions.push(CONTENT_TYPES.find(ct => ct.id === 'comparison-analysis')!);
  }

  // Add social media options
  suggestions.push(
    CONTENT_TYPES.find(ct => ct.id === 'twitter-thread')!,
    CONTENT_TYPES.find(ct => ct.id === 'linkedin-post')!
  );

  // Add article/blog option
  suggestions.push(CONTENT_TYPES.find(ct => ct.id === 'blog-post')!);

  return suggestions;
}
// Documents store a coarse `type` for filtering plus, since 2026, the exact
// CONTENT_TYPES id. Older documents only have the coarse value, so fall back to
// the best representative of that bucket.
const COARSE_TYPE_FALLBACK: Record<string, string> = {
  blog: 'blog-post',
  twitter: 'twitter-thread',
  linkedin: 'linkedin-post',
  report: 'comprehensive-report',
  outline: 'executive-summary',
  custom: 'blog-post',
};

export function resolveContentType(content: {
  contentTypeId?: string;
  type?: string;
}): ContentType | undefined {
  const id = content.contentTypeId || COARSE_TYPE_FALLBACK[content.type ?? ''];
  return id ? getContentTypeById(id) : undefined;
}

/** Display label for a coarse stored `type`, which spans several content types. */
export const COARSE_TYPE_LABELS: Record<string, string> = {
  blog: 'Articles & Tutorials',
  twitter: 'Twitter/X Threads',
  linkedin: 'LinkedIn Posts',
  report: 'Reports & Analysis',
  outline: 'Summaries',
  custom: 'Other',
};

export function coarseTypeLabel(type: string): string {
  return COARSE_TYPE_LABELS[type] || type;
}
