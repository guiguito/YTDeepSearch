'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ChatPage() {
  const router = useRouter();
  
  // Redirect to unified workspace with chat tab selected
  useEffect(() => {
    router.replace('/workspace?tab=chat');
  }, [router]);
  
  return null;
}
