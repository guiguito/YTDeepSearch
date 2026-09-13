import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '@/lib/api/rate-limit';

/**
 * GET /api/suggestions
 * 
 * Fetches YouTube search suggestions/autocomplete based on user input.
 * Uses YouTube's autocomplete API to provide real-time suggestions.
 */
export async function GET(request: NextRequest) {
  // Deliberately public: this proxies Google's free autocomplete endpoint, costs
  // no quota and leaks nothing, and it is the only route the signed-out landing
  // hero calls. Gating it would remove autocomplete from the marketing page for
  // no security gain. Budgeted by IP instead of uid.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const limited = rateLimit(`ip:${ip}`, 'cheap');
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get('q');

    if (!query || query.trim().length < 2) {
      return NextResponse.json({
        success: true,
        data: { suggestions: [] },
      });
    }

    // YouTube autocomplete API endpoint
    // This is an unofficial but publicly available endpoint used by YouTube's search box
    const url = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&q=${encodeURIComponent(query)}`;

    const response = await fetch(url, {
      headers: {
        'Accept': 'application/json',
        'Accept-Charset': 'utf-8',
      },
    });

    if (!response.ok) {
      throw new Error(`YouTube API error: ${response.status}`);
    }

    // YouTube API returns ISO-8859-1 encoded data, not UTF-8
    // We need to decode it properly to handle accented characters
    const buffer = await response.arrayBuffer();
    const decoder = new TextDecoder('iso-8859-1');
    const text = decoder.decode(buffer);
    
    // The response is JSONP format, we need to extract the JSON
    // Format: window.google.ac.h(["query", [["suggestion1"],["suggestion2"],...]])
    const jsonMatch = text.match(/\[([\s\S]*)\]/);
    if (!jsonMatch) {
      throw new Error('Failed to parse suggestions response');
    }

    const data = JSON.parse(`[${jsonMatch[1]}]`);
    
    // Extract suggestions from the response
    // data[1] contains the array of suggestions, each as [text, type]
    const suggestions: string[] = data[1]
      ? data[1].map((item: [string, unknown]) => item[0])
      : [];

    return NextResponse.json({
      success: true,
      data: { suggestions: suggestions.slice(0, 8) }, // Limit to 8 suggestions
    });
  } catch (error) {
    console.error('Error fetching suggestions:', error);
    return NextResponse.json(
      {
        success: false,
        error: {
          message: error instanceof Error ? error.message : 'Failed to fetch suggestions',
        },
      },
      { status: 500 }
    );
  }
}
