import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { ApiResponse } from '@/types';
import { uploadIllustration } from '@/lib/firebase/storage';
import { getAdminFirestore } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY || '');

interface GenerateIllustrationRequest {
  contentId: string;
  userId: string;
  content?: string; // Optional: content to generate prompt from
  prompt?: string; // Optional: direct prompt to use
  setAsDefault?: boolean;
}

interface IllustrationResponse {
  illustration: {
    id: string;
    url: string;
    prompt: string;
    createdAt: number;
    storagePath: string;
  };
}

export async function POST(request: NextRequest): Promise<NextResponse<ApiResponse<IllustrationResponse>>> {
  try {
    const body: GenerateIllustrationRequest = await request.json();
    const { contentId, userId, content, prompt: directPrompt, setAsDefault } = body;

    if (!contentId || !userId) {
      return NextResponse.json({
        success: false,
        error: { message: 'Missing required fields: contentId and userId' },
      }, { status: 400 });
    }

    let illustrationPrompt = directPrompt;

    // If no direct prompt provided, generate one from content
    if (!illustrationPrompt && content) {
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash-exp' });
      
      const promptGenerationResult = await model.generateContent({
        contents: [{
          role: 'user',
          parts: [{
            text: `Based on the following content, create a detailed visual description for an illustration that would effectively represent and complement this content. The description should be clear, specific, and suitable for an AI image generator. Focus on the main themes, mood, and key visual elements.

Content:
${content.substring(0, 2000)}

Provide only the visual description, no explanation or additional text.`
          }]
        }]
      });

      illustrationPrompt = promptGenerationResult.response.text().trim();
    }

    if (!illustrationPrompt) {
      return NextResponse.json({
        success: false,
        error: { message: 'No prompt provided or generated' },
      }, { status: 400 });
    }

    // Generate image using Gemini 2.5 Flash Image
    const imageModel = genAI.getGenerativeModel({ model: 'gemini-2.5-flash-image' });
    
    const imageResult = await imageModel.generateContent({
      contents: [{
        role: 'user',
        parts: [{
          text: illustrationPrompt
        }]
      }]
    });

    // Extract image data from response
    const response = imageResult.response;
    const imagePart = response.candidates?.[0]?.content?.parts?.find(part => 'inlineData' in part);
    
    if (!imagePart || !('inlineData' in imagePart) || !imagePart.inlineData) {
      throw new Error('No image data in response');
    }

    // Convert base64 to Blob
    const base64Data = imagePart.inlineData.data;
    const mimeType = imagePart.inlineData.mimeType || 'image/png';
    const imageBlob = new Blob(
      [Uint8Array.from(atob(base64Data), c => c.charCodeAt(0))],
      { type: mimeType }
    );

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
