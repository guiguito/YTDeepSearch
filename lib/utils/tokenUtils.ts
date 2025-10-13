/**
 * Simple token estimation based on text length
 * This is a rough approximation - actual tokenization depends on the specific model
 * For more accuracy, you could use a proper tokenizer like `tiktoken`
 */
export function estimateTokenCount(text: string): number {
  // Rough approximation: 1 token ≈ 4 characters for English text
  // This is based on OpenAI's general guidelines
  const avgCharsPerToken = 4;
  return Math.ceil(text.length / avgCharsPerToken);
}

/**
 * Count tokens in multiple transcripts
 */
export function countTranscriptTokens(transcripts: string[]): number {
  return transcripts.reduce((total, transcript) => {
    return total + estimateTokenCount(transcript);
  }, 0);
}

/**
 * Format token count with appropriate units (K, M)
 */
export function formatTokenCount(count: number): string {
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}K`;
  }
  return count.toString();
}

/**
 * Calculate context window usage percentage
 */
export function calculateContextUsage(tokenCount: number, maxTokens = 1000000): number {
  return Math.min((tokenCount / maxTokens) * 100, 100);
}

/**
 * Get context warning level based on usage
 */
export function getContextWarningLevel(tokenCount: number, maxTokens = 1000000): 'safe' | 'warning' | 'danger' {
  const usage = calculateContextUsage(tokenCount, maxTokens);
  
  if (usage >= 80) return 'danger';
  if (usage >= 60) return 'warning';
  return 'safe';
}

/**
 * Get remaining context window tokens
 */
export function getRemainingTokens(tokenCount: number, maxTokens = 1000000): number {
  return Math.max(maxTokens - tokenCount, 0);
}