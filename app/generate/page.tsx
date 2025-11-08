'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function GeneratePage() {
  const router = useRouter();
  
  // Redirect to unified workspace with write tab selected
  useEffect(() => {
    router.replace('/workspace?tab=write');
  }, [router]);
  
  return null;
}
