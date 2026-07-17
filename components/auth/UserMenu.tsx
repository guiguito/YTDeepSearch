'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { signOut } from '@/lib/firebase/auth';
import { FolderOpen, FileText, Settings } from 'lucide-react';
import { PreferencesModal } from '@/components/PreferencesModal';

export const UserMenu: React.FC = () => {
  const { user } = useAuth();
  const router = useRouter();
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
        className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-100"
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
          <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white font-semibold">
            {user.email?.[0].toUpperCase() || 'U'}
          </div>
        )}
        <span className="hidden md:block text-sm font-medium">
          {user.displayName || user.email}
        </span>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-lg border border-gray-200 z-20">
            <div className="p-4 border-b border-gray-200">
              <p className="text-sm font-medium text-gray-900">
                {user.displayName || 'User'}
              </p>
              <p className="text-xs text-gray-500 truncate">{user.email}</p>
            </div>
            <div className="p-2">
              <button
                onClick={() => {
                  router.push('/projects');
                  setIsOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md flex items-center gap-2"
              >
                <FolderOpen className="w-4 h-4" strokeWidth={1.5} />
                Projects
              </button>
              <button
                onClick={() => {
                  router.push('/archive');
                  setIsOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md flex items-center gap-2"
              >
                <FileText className="w-4 h-4" strokeWidth={1.5} />
                Content Created
              </button>
              <div className="border-t border-gray-200 my-2"></div>
              <button
                onClick={() => {
                  setIsOpen(false);
                  setPreferencesOpen(true);
                }}
                className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md flex items-center gap-2"
              >
                <Settings className="w-4 h-4" strokeWidth={1.5} />
                Preferences
              </button>
              <div className="border-t border-gray-200 my-2"></div>
              <button
                onClick={handleSignOut}
                disabled={loading}
                className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-md disabled:opacity-50"
              >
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
