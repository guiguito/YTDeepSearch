import type { Metadata } from 'next';
import { Toaster } from 'sonner';
import { Shell } from '@/components/Shell';
import { AppProvider } from '@/lib/app';
import { JobsProvider } from '@/lib/jobs';
import { WorkspaceProvider } from '@/lib/workspace';
import './globals.css';

export const metadata: Metadata = { title: 'YouTube Deep Search' };

// Runs before first paint so a dark theme never flashes white. Mirrors applyTheme in lib/app.tsx.
const THEME = `(function(){var t=localStorage.getItem('theme');document.documentElement.classList.toggle('dark',t==='dark'||((!t||t==='system')&&matchMedia('(prefers-color-scheme: dark)').matches))})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME }} /></head>
      <body>
        <AppProvider>
          <JobsProvider><WorkspaceProvider><Shell>{children}</Shell></WorkspaceProvider></JobsProvider>
        </AppProvider>
        <Toaster position="bottom-right" toastOptions={{ style: { background: 'var(--popover)', color: 'var(--foreground)', borderColor: 'var(--border)' } }} />
      </body>
    </html>
  );
}
