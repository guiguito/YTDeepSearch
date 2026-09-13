import { NextRequest, NextResponse } from 'next/server';
import { generateSearchQueries } from '@/lib/ai/search-queries';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'ai-light');
  if (limited) return limited;

  try {
    const { userInput } = await request.json();

    if (!userInput || typeof userInput !== 'string') {
      return NextResponse.json(
        { error: 'User input is required' },
        { status: 400 }
      );
    }

    const result = await generateSearchQueries(userInput);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error in generate-queries API:', error);
    return NextResponse.json(
      { error: 'Failed to generate search queries' },
      { status: 500 }
    );
  }
}
