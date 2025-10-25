'use client';

import React from 'react';
import { useAuth } from '@/lib/context/AuthContext';
import { LoginButton } from './LoginButton';

interface AuthGuardProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export const AuthGuard: React.FC<AuthGuardProps> = ({ children, fallback }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (!user) {
    if (fallback) {
      return <>{fallback}</>;
    }

    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-6 p-4">
        <div className="text-center">
          <h1 className="text-3xl font-bold mb-2">Sign in Required</h1>
          <p className="text-gray-600 mb-6">
            Please sign in to access this feature
          </p>
        </div>
        <LoginButton />
      </div>
    );
  }

  return <>{children}</>;
};
