import { NextRequest, NextResponse } from 'next/server';
import { chatWithVideos } from '@/lib/ai/chat';
import { getMultipleTranscripts } from '@/lib/services/transcript';
import { ApiResponse, ChatRequest, ChatResponse } from '@/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as ChatRequest;
    const { message, context, history } = body;

    if (!message) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Message is required', code: 'MISSING_MESSAGE' },
        },
        { status: 400 }
      );
    }

    if (!context || !context.videos || context.videos.length === 0) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Video context is required', code: 'MISSING_CONTEXT' },
        },
        { status: 400 }
      );
    }

    // Fetch transcripts if not already in context
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let transcripts: Map<string, any>;
    if (context.transcripts && context.transcripts.length > 0) {
      // Convert array to Map
      transcripts = new Map(
        context.transcripts.map((t) => [t.videoId, t])
      );
    } else {
      // Fetch transcripts
      transcripts = await getMultipleTranscripts(context.videos);
    }

    // Process chat
    const result = await chatWithVideos(
      {
        message,
        context: {
          ...context,
          transcripts: Array.from(transcripts.values()),
        },
        history: history || [],
      },
      transcripts
    );

    return NextResponse.json<ApiResponse<ChatResponse>>({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Chat API error:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: { message: 'Failed to process chat message', code: 'CHAT_ERROR' },
      },
      { status: 500 }
    );
  }
}
