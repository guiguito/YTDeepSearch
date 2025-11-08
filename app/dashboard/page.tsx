'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function DashboardRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  
  useEffect(() => {
    // Preserve query parameters when redirecting
    const params = new URLSearchParams(searchParams.toString());
    
    // If no tab is specified, default to selection tab
    if (!params.has('tab')) {
      params.set('tab', 'selection');
    }
    
    const queryString = params.toString();
    const redirectUrl = queryString ? `/workspace?${queryString}` : '/workspace?tab=selection';
    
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
