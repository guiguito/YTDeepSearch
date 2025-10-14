'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function GeneratePage() {
  const router = useRouter();
  
  // Redirect to unified create page with generate tab selected
  useEffect(() => {
    router.replace('/create?tab=generate');
  }, [router]);
  
  return null;
}
