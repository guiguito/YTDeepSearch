'use client';

import { Button } from '@/components/ui/button';
import Link from 'next/link';

interface HeaderProps {
  title?: string;
}

export function Header({ title = "YouTube Deep Search" }: HeaderProps) {

  return (
    <header className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2">
              <h1 className="text-xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                {title}
              </h1>
            </Link>
            
            <nav className="hidden md:flex items-center gap-4">
              <Link href="/dashboard">
                <Button variant="ghost" size="sm">
                  Dashboard
                </Button>
              </Link>
              <Link href="/create">
                <Button variant="ghost" size="sm">
                  Create
                </Button>
              </Link>
              <Link href="/projects">
                <Button variant="ghost" size="sm">
                  Projects
                </Button>
              </Link>
              <Link href="/archive">
                <Button variant="ghost" size="sm">
                  Archive
                </Button>
              </Link>
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}