import { NextRequest, NextResponse } from 'next/server';
import { generateSearchQueries } from '@/lib/ai/search-queries';

export async function POST(request: NextRequest) {
  try {
    const { userInput } = await request.json();

    if (!userInput || typeof userInput !== 'string') {
      return NextResponse.json(
        { error: 'User input is required' },
        { status: 400 }
      );
    }

    console.log('Generating search queries for:', userInput);

    const result = await generateSearchQueries(userInput);

    console.log('Generated queries:', result);

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error in generate-queries API:', error);
    return NextResponse.json(
      { error: 'Failed to generate search queries' },
      { status: 500 }
    );
  }
}
