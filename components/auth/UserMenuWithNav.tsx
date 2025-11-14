'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/lib/context/AuthContext';
import { signOut } from '@/lib/firebase/auth';
import { LayoutDashboard, FolderOpen, FileText, LogOut, ChevronDown, Settings } from 'lucide-react';
import { PreferencesModal } from '@/components/PreferencesModal';

export const UserMenuWithNav: React.FC = () => {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  const handleSignOut = async () => {
    try {
      setLoading(true);
      await signOut();
      setIsOpen(false);
    } catch (err) {
      console.error('Sign-out error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (!user) return null;

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-accent transition-colors"
      >
        {user.photoURL ? (
          <Image
            src={user.photoURL}
            alt={user.displayName || 'User'}
            width={32}
            height={32}
            className="w-8 h-8 rounded-full"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-semibold">
            {user.email?.[0].toUpperCase() || 'U'}
          </div>
        )}
        <span className="hidden md:block text-sm font-medium">
          {user.displayName || user.email?.split('@')[0]}
        </span>
        <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} strokeWidth={1.5} />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-lg shadow-lg border border-gray-200 dark:border-slate-800 z-20">
            {/* User Info */}
            <div className="p-4 border-b border-gray-200 dark:border-slate-800">
              <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                {user.displayName || 'User'}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{user.email}</p>
            </div>
            
            {/* Navigation Links */}
            <div className="p-2">
              <Link
                href="/workspace"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-accent rounded-md transition-colors"
              >
                <LayoutDashboard className="w-4 h-4" strokeWidth={1.5} />
                Workspace
              </Link>
              
              <Link
                href="/projects"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-accent rounded-md transition-colors"
              >
                <FolderOpen className="w-4 h-4" strokeWidth={1.5} />
                Projects
              </Link>
              
              <Link
                href="/archive"
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-3 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-accent rounded-md transition-colors"
              >
                <FileText className="w-4 h-4" strokeWidth={1.5} />
                Content Created
              </Link>
              
              <div className="my-2 border-t border-gray-200 dark:border-slate-800" />
              
              <button
                onClick={() => {
                  setIsOpen(false);
                  setPreferencesOpen(true);
                }}
                className="flex items-center gap-3 w-full px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-accent rounded-md transition-colors"
              >
                <Settings className="w-4 h-4" strokeWidth={1.5} />
                Preferences
              </button>
              
              <div className="my-2 border-t border-gray-200 dark:border-slate-800" />
              
              <button
                onClick={handleSignOut}
                disabled={loading}
                className="flex items-center gap-3 w-full px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 rounded-md disabled:opacity-50 transition-colors"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.5} />
                {loading ? 'Signing out...' : 'Sign out'}
              </button>
            </div>
          </div>
        </>
      )}
      
      {/* Preferences Modal */}
      <PreferencesModal 
        open={preferencesOpen} 
        onOpenChange={setPreferencesOpen} 
      />
    </div>
  );
};
