'use client';

import Link from 'next/link';
import Image from 'next/image';
import { UserMenu } from '@/components/auth/UserMenu';
import { LoginButton } from '@/components/auth/LoginButton';
import { useAuth } from '@/lib/context/AuthContext';

interface HeaderProps {
  title?: string;
}

export function Header({ title = "YouTube Deep Search" }: HeaderProps) {
  const { user } = useAuth();

  return (
    <header className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <Image
              src="/logo.svg"
              alt="YouTube Deep Search logo"
              width={28}
              height={28}
              className="w-7 h-7"
            />
            <h1 className="text-xl font-semibold tracking-tight bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent">
              {title}
            </h1>
          </Link>
          
          {user ? <UserMenu /> : <LoginButton />}
        </div>
      </div>
    </header>
  );
}
