import { NextRequest, NextResponse } from 'next/server';
import { ApiResponse } from '@/types';
import { getAdminFirestore } from '@/lib/firebase/admin';

interface SetDefaultIllustrationRequest {
  contentId: string;
  userId: string;
  illustrationId: string;
}

interface SetDefaultIllustrationResponse {
  success: boolean;
}

export async function POST(request: NextRequest): Promise<NextResponse<ApiResponse<SetDefaultIllustrationResponse>>> {
  try {
    const body: SetDefaultIllustrationRequest = await request.json();
    const { contentId, userId, illustrationId } = body;

    if (!contentId || !userId || !illustrationId) {
      return NextResponse.json({
        success: false,
        error: { message: 'Missing required fields' },
      }, { status: 400 });
    }

    // Update Firestore document using Admin SDK
    const firestore = getAdminFirestore();
    const contentRef = firestore.collection('users').doc(userId).collection('generatedContent').doc(contentId);
    
    await contentRef.update({
      defaultIllustrationId: illustrationId,
      updatedAt: Date.now(),
    });

    return NextResponse.json({
      success: true,
      data: { success: true },
    });
  } catch (error) {
    console.error('Error setting default illustration:', error);
    return NextResponse.json({
      success: false,
      error: { 
        message: error instanceof Error ? error.message : 'Failed to set default illustration',
      },
    }, { status: 500 });
  }
}
