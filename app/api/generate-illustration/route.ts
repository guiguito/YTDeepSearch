import { NextRequest, NextResponse } from 'next/server';
import { ai, getModel } from '@/lib/ai/config';
import { uploadIllustration } from '@/lib/firebase/storage';
import { getAdminFirestore } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { requireUser, isDenied } from '@/lib/api/auth';
import { rateLimit } from '@/lib/api/rate-limit';

const IMAGE_MODEL = 'googleai/gemini-2.5-flash-image';

interface GenerateIllustrationRequest {
  contentId: string;
  content?: string; // Optional: content to generate prompt from
  prompt?: string; // Optional: direct prompt to use
  setAsDefault?: boolean;
}

export async function POST(request: NextRequest): Promise<Response> {
  const auth = await requireUser(request);
  if (isDenied(auth)) return auth.error;
  const limited = rateLimit(auth.uid, 'ai-heavy');
  if (limited) return limited;

  try {
    const body: GenerateIllustrationRequest = await request.json();
    const { contentId, content, prompt: directPrompt, setAsDefault } = body;
    // Ownership comes from the verified token, never the request body.
    const userId = auth.uid;

    if (!contentId) {
      return NextResponse.json({
        success: false,
        error: { message: 'Missing required field: contentId' },
      }, { status: 400 });
    }

    let illustrationPrompt = directPrompt;

    // If no direct prompt provided, generate one from content
    if (!illustrationPrompt && content) {
      const promptGeneration = await ai.generate({
        model: getModel(undefined, true),
        prompt: `Write one image-generation prompt for an editorial illustration that represents the content below.

Content:
${content.substring(0, 2000)}

Requirements:
- One scene, one clear focal subject that embodies the main idea. Use a visual metaphor if the topic is abstract.
- Specify: subject, setting, composition (e.g. centered, wide shot), colour palette (3 colours max), lighting, art style (e.g. flat vector, editorial illustration, isometric, watercolour).
- No text, letters, logos, or watermarks in the image. No real people's faces.
- 40-80 words. Plain descriptive sentences, no bullet points, no headings.

Output only the prompt.`,
      });

      illustrationPrompt = promptGeneration.text.trim();
    }

    if (!illustrationPrompt) {
      return NextResponse.json({
        success: false,
        error: { message: 'No prompt provided or generated' },
      }, { status: 400 });
    }

    // Generate image using Gemini 2.5 Flash Image
    const imageResult = await ai.generate({
      model: IMAGE_MODEL,
      prompt: illustrationPrompt,
    });

    if (!imageResult.media) {
      throw new Error('No image data in response');
    }

    // media.url is a data: URL — fetch decodes it straight to a Blob
    const imageBlob = await fetch(imageResult.media.url).then((r) => r.blob());

    // Upload to Firebase Storage
    const { url, storagePath } = await uploadIllustration(userId, contentId, imageBlob);

    // Create illustration object
    const illustration = {
      id: `ill_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      url,
      prompt: illustrationPrompt,
      createdAt: Date.now(),
      storagePath,
    };

    // Update Firestore document using Admin SDK
    const firestore = getAdminFirestore();
    const contentRef = firestore.collection('users').doc(userId).collection('generatedContent').doc(contentId);
    
    // Check if this is the first illustration
    const contentDoc = await contentRef.get();
    const currentData = contentDoc.data();
    const currentIllustrations = currentData?.illustrations || [];
    const isFirstIllustration = currentIllustrations.length === 0;
    
    const updateData: {
      illustrations: FirebaseFirestore.FieldValue;
      updatedAt: number;
      defaultIllustrationId?: string;
    } = {
      illustrations: FieldValue.arrayUnion(illustration),
      updatedAt: Date.now(),
    };

    // Set as default if it's the first illustration or explicitly requested
    if (isFirstIllustration || setAsDefault) {
      updateData.defaultIllustrationId = illustration.id;
    }

    await contentRef.update(updateData);

    return NextResponse.json({
      success: true,
      data: { illustration },
    });
  } catch (error) {
    console.error('Error generating illustration:', error);
    return NextResponse.json({
      success: false,
      error: { 
        message: error instanceof Error ? error.message : 'Failed to generate illustration',
      },
    }, { status: 500 });
  }
}
