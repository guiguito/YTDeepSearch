import { getAdminStorage } from './admin';

// Get storage bucket from Admin SDK
const getBucket = () => {
  const storage = getAdminStorage();
  return storage.bucket(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET);
};

/**
 * Uploads an image to Firebase Storage (Server-side only - uses Admin SDK)
 * @param userId - User ID for the directory path
 * @param contentId - Content ID for the directory path
 * @param imageBlob - Image data as Blob
 * @param filename - Optional filename (will be generated if not provided)
 * @returns Download URL of the uploaded image
 */
export async function uploadIllustration(
  userId: string,
  contentId: string,
  imageBlob: Blob,
  filename?: string
): Promise<{ url: string; storagePath: string }> {
  try {
    // Generate filename if not provided
    const finalFilename = filename || `illustration_${Date.now()}_${Math.random().toString(36).substring(7)}.png`;
    
    // Create storage path: users/{userId}/content/{contentId}/illustrations/{filename}
    const storagePath = `users/${userId}/content/${contentId}/illustrations/${finalFilename}`;
    
    // Convert Blob to Buffer for Admin SDK
    const arrayBuffer = await imageBlob.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    // Create file reference
    const bucket = getBucket();
    const file = bucket.file(storagePath);
    
    // Upload the image
    await file.save(buffer, {
      contentType: imageBlob.type || 'image/png',
      metadata: {
        metadata: {
          uploadedAt: new Date().toISOString(),
        },
      },
    });
    
    // Make the file publicly accessible
    await file.makePublic();
    
    // Get the public URL
    const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    const url = `https://storage.googleapis.com/${bucketName}/${storagePath}`;
    
    return { url, storagePath };
  } catch (error) {
    console.error('Error uploading illustration:', error);
    throw new Error('Failed to upload illustration');
  }
}

/**
 * Deletes an illustration from Firebase Storage (Server-side only - uses Admin SDK)
 * @param storagePath - Full storage path of the image
 */
export async function deleteIllustration(storagePath: string): Promise<void> {
  try {
    const bucket = getBucket();
    const file = bucket.file(storagePath);
    await file.delete();
  } catch (error) {
    console.error('Error deleting illustration:', error);
    throw new Error('Failed to delete illustration');
  }
}

/**
 * Gets the public URL for an existing illustration (Server-side only - uses Admin SDK)
 * @param storagePath - Full storage path of the image
 * @returns Public URL of the image
 */
export async function getIllustrationUrl(storagePath: string): Promise<string> {
  try {
    // Return public URL (file must be made public first)
    const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    return `https://storage.googleapis.com/${bucketName}/${storagePath}`;
  } catch (error) {
    console.error('Error getting illustration URL:', error);
    throw new Error('Failed to get illustration URL');
  }
}
