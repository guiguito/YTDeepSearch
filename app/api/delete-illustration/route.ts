import { NextRequest, NextResponse } from 'next/server';
import { deleteIllustration } from '@/lib/firebase/storage';
import { getAdminFirestore } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

interface DeleteIllustrationRequest {
  contentId: string;
  illustration: {
    id: string;
    url: string;
    prompt: string;
    createdAt: number;
    storagePath: string;
  };
  defaultIllustrationId?: string;
}


export async function POST(request: NextRequest): Promise<Response> {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'cheap');
  if (limited) return limited;

  try {
    const body: DeleteIllustrationRequest = await request.json();
    const { contentId, illustration, defaultIllustrationId } = body;
    // Ownership comes from the verified token, never the request body.
    const userId = auth.uid;

    if (!contentId || !illustration) {
      return NextResponse.json({
        success: false,
        error: { message: 'Missing required fields' },
      }, { status: 400 });
    }

    // Delete from Firebase Storage
    await deleteIllustration(illustration.storagePath);

    // Update Firestore document using Admin SDK
    const firestore = getAdminFirestore();
    const contentRef = firestore.collection('users').doc(userId).collection('generatedContent').doc(contentId);
    
    // Get current document to check remaining illustrations
    const contentDoc = await contentRef.get();
    const currentData = contentDoc.data();
    const currentIllustrations = currentData?.illustrations || [];
    
    // Remove the deleted illustration
    const remainingIllustrations = currentIllustrations.filter(
      (ill: { id: string }) => ill.id !== illustration.id
    );

    const updateData: {
      illustrations: FirebaseFirestore.FieldValue;
      defaultIllustrationId?: string;
    } = {
      illustrations: FieldValue.arrayRemove(illustration),
    };

    // If deleting the default illustration, set next one as default or remove default
    if (defaultIllustrationId === illustration.id) {
      if (remainingIllustrations.length > 0) {
        updateData.defaultIllustrationId = remainingIllustrations[0].id;
      } else {
        updateData.defaultIllustrationId = '';
      }
    }

    await contentRef.update(updateData);

    return NextResponse.json({
      success: true,
      data: {
        success: true,
        newDefaultId: updateData.defaultIllustrationId,
      },
    });
  } catch (error) {
    console.error('Error deleting illustration:', error);
    return NextResponse.json({
      success: false,
      error: { 
        message: error instanceof Error ? error.message : 'Failed to delete illustration',
      },
    }, { status: 500 });
  }
}
