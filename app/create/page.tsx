'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function CreateRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  
  useEffect(() => {
    // Preserve query parameters when redirecting
    const params = new URLSearchParams(searchParams.toString());
    
    // Map old tab names to new workspace tabs
    const oldTab = params.get('tab');
    if (oldTab === 'generate') {
      params.set('tab', 'write');
    } else if (!oldTab) {
      // Default to chat tab if no tab specified
      params.set('tab', 'chat');
    }
    
    const queryString = params.toString();
    const redirectUrl = queryString ? `/workspace?${queryString}` : '/workspace?tab=chat';
    
    router.replace(redirectUrl);
  }, [router, searchParams]);
  
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <div className="text-center space-y-4">
        <div className="w-12 h-12 mx-auto border-4 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-muted-foreground">Redirecting to workspace...</p>
      </div>
    </div>
  );
}
