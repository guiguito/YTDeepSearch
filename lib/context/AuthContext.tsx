'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase/config';
import { userDb } from '@/lib/firebase/firestore';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  error: string | null;
  /** Gates the model selector. Enforced server-side too — see lib/api/auth.ts. */
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  error: null,
  isAdmin: false,
});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const auth = getFirebaseAuth();
    
    // Subscribe to auth state changes
    const unsubscribe = onAuthStateChanged(
      auth,
      async (currentUser) => {
        setUser(currentUser);
        setLoading(false);
        
        // Create/update user profile in Firestore on first login
        if (currentUser) {
          try {
            await userDb.setUserProfile(currentUser.uid, {
              email: currentUser.email,
              displayName: currentUser.displayName,
              photoURL: currentUser.photoURL,
              createdAt: currentUser.metadata.creationTime,
              lastLoginAt: currentUser.metadata.lastSignInTime,
            });
          } catch (err) {
            console.error('Error updating user profile:', err);
          }

          // Read the profile back for isAdmin. After the merge above, so a
          // first-ever sign-in reads a document that exists. Failures fail
          // closed — this is a permission flag.
          try {
            const profile = await userDb.getUserProfile(currentUser.uid);
            setIsAdmin(profile?.isAdmin === true);
          } catch (err) {
            console.error('Error reading admin flag:', err);
            setIsAdmin(false);
          }
        } else {
          setIsAdmin(false);
        }
      },
      (err) => {
        console.error('Auth state change error:', err);
        setError(err.message);
        setLoading(false);
      }
    );

    // Cleanup subscription on unmount
    return () => unsubscribe();
  }, []);

  const value = {
    user,
    loading,
    error,
    isAdmin,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
