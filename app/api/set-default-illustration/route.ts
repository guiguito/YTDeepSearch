import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase/admin';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

interface SetDefaultIllustrationRequest {
  contentId: string;
  illustrationId: string;
}


export async function POST(request: NextRequest): Promise<Response> {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'cheap');
  if (limited) return limited;

  try {
    const body: SetDefaultIllustrationRequest = await request.json();
    const { contentId, illustrationId } = body;
    // Ownership comes from the verified token, never the request body: these
    // routes use the Admin SDK and bypass firestore.rules entirely.
    const userId = auth.uid;

    if (!contentId || !illustrationId) {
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
