import { NextRequest, NextResponse } from 'next/server';
import { generateContent } from '@/lib/ai/content-generation';
import { getMultipleTranscripts } from '@/lib/services/transcript';
import { ApiResponse, ContentGenerationRequest, ContentGenerationResponse } from '@/types';
import { ModelId } from '@/lib/context/AppContext';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as ContentGenerationRequest & { contentType?: string; modelId?: ModelId };
    const { videos, topic, format, contentType, modelId } = body;

    if (!videos || !Array.isArray(videos) || videos.length === 0) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Videos array is required', code: 'MISSING_VIDEOS' },
        },
        { status: 400 }
      );
    }

    if (!topic) {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: { message: 'Topic is required', code: 'MISSING_TOPIC' },
        },
        { status: 400 }
      );
    }

    // Fetch transcripts for all videos
    const transcripts = await getMultipleTranscripts(videos);

    // Generate content with optional content type and model
    const result = await generateContent({ videos, topic, format }, transcripts, contentType, modelId);

    return NextResponse.json<ApiResponse<ContentGenerationResponse>>({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Content generation API error:', error);
    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: { message: 'Failed to generate content', code: 'GENERATION_ERROR' },
      },
      { status: 500 }
    );
  }
}
