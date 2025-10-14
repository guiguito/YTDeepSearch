'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ChatPage() {
  const router = useRouter();
  
  // Redirect to unified create page with chat tab selected
  useEffect(() => {
    router.replace('/create?tab=chat');
  }, [router]);
  
  return null;
}
