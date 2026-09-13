'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Search, Sparkles, Video, FolderOpen, FileText } from 'lucide-react';
import { SearchSuggestions } from '@/components/SearchSuggestions';
import { useApp } from '@/lib/context/AppContext';
import { UserMenu } from '@/components/auth/UserMenu';
import { LoginButton } from '@/components/auth/LoginButton';
import { AuthModal } from '@/components/auth/AuthModal';
import { useAuth } from '@/lib/context/AuthContext';
import { RecentProjects } from '@/components/projects/RecentProjects';
import { RecentContent } from '@/components/content/RecentContent';

export default function HomeClient() {
  const [topic, setTopic] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const router = useRouter();
  const { user } = useAuth();
  const { clearAll } = useApp();
  
  // Clear any existing topic state when component mounts
  useEffect(() => {
    setTopic('');
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;

    // Check if user is logged in
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    performSearch();
  };

  const performSearch = () => {
    setIsLoading(true);
    // Start a fresh workspace for this topic
    clearAll();
    // Navigate to workspace with the search topic
    // Add a timestamp to preserve deep links but not used for clearing anymore
    router.push(`/workspace?topic=${encodeURIComponent(topic.trim())}&t=${Date.now()}&tab=selection`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      {/* Auth Header */}
      <div className="w-full border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Image
              src="/logo.svg"
              alt="YouTube Deep Search logo"
              width={24}
              height={24}
              className="w-6 h-6"
            />
            <span className="text-sm font-semibold tracking-tight bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent">
              YouTube Deep Search
            </span>
          </div>
          <div>
            {user ? <UserMenu /> : <LoginButton />}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col items-center justify-center p-4">
        <main className="w-full max-w-2xl mx-auto space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="flex flex-col items-center gap-6 my-12">
            <Image
              src="/logo.svg"
              alt="YouTube Deep Search logo"
              width={160}
              height={160}
              className="w-32 h-32 md:w-40 md:h-40"
            />
            <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent">
              YouTube Deep Search
            </h1>
          </div>
          <p className="text-lg md:text-xl text-muted-foreground">
            Learn smarter with AI-powered video curation
          </p>
          <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-yellow-500" strokeWidth={1.5} />
              <span>Smart Video Selection</span>
            </div>
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-blue-500" strokeWidth={1.5} />
              <span>AI-Powered Analysis</span>
            </div>
          </div>
        </div>

        {/* Search Form */}
        <form onSubmit={handleSearch} className="space-y-4">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground z-10" strokeWidth={1.5} />
            <Input
              type="text"
              placeholder="What do you want to learn about from YouTube videos?"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              className="pl-12 pr-4 py-6 text-lg bg-white dark:bg-slate-800 border-2 focus:border-primary"
              disabled={isLoading}
            />
            <SearchSuggestions
              query={topic}
              onSelect={(suggestion) => {
                setTopic(suggestion);
                setShowSuggestions(false);
              }}
              isVisible={showSuggestions}
              onVisibilityChange={setShowSuggestions}
            />
          </div>
          <Button
            type="submit"
            size="lg"
            className="w-full py-6 text-lg font-medium"
            disabled={!topic.trim() || isLoading}
          >
            {isLoading ? (
              <>
                <span className="animate-spin mr-2">⚡</span>
                Searching...
              </>
            ) : (
              <>
                <Search className="w-5 h-5 mr-2" strokeWidth={1.5} />
                Start Learning
              </>
            )}
          </Button>
        </form>

        {/* Features */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-12">
          <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-900/60 border shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
            <h3 className="font-semibold tracking-tight mb-2">🎯 Smart Selection</h3>
            <p className="text-sm text-muted-foreground">
              AI analyzes and selects the best videos for your topic
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-900/60 border shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
            <h3 className="font-semibold tracking-tight mb-2">📝 Generate Reports</h3>
            <p className="text-sm text-muted-foreground">
              Create comprehensive summaries from multiple videos
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-900/60 border shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
            <h3 className="font-semibold tracking-tight mb-2">💬 Chat with Videos</h3>
            <p className="text-sm text-muted-foreground">
              Ask questions about the content and get instant answers
            </p>
          </div>
        </div>

        {/* Example Topics */}
        <div className="text-center space-y-3">
          <p className="text-sm text-muted-foreground">Try searching for:</p>
          <div className="flex flex-wrap justify-center gap-2">
            {['React Hooks', 'Machine Learning', 'Guitar Tutorial', 'Photography', 'TypeScript'].map((example) => (
              <button
                key={example}
                onClick={() => setTopic(example)}
                className="px-4 py-2 text-sm rounded-full bg-white dark:bg-slate-800 border hover:border-primary/60 hover:-translate-y-0.5 hover:shadow-sm transition-all"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        {/* Recent Projects - Only show for logged in users */}
        {user && (
          <div className="space-y-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-5 h-5 text-primary" strokeWidth={1.5} />
                  <h2 className="text-xl font-semibold tracking-tight">Recent Projects</h2>
                </div>
                <button
                  onClick={() => router.push('/projects')}
                  className="text-sm text-primary hover:underline font-medium"
                >
                  Show All →
                </button>
              </div>
              <RecentProjects maxProjects={3} />
            </div>
            
            {/* Recent Content Created */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" strokeWidth={1.5} />
                  <h2 className="text-xl font-semibold tracking-tight">Recent Content Created</h2>
                </div>
                <button
                  onClick={() => router.push('/archive')}
                  className="text-sm text-primary hover:underline font-medium"
                >
                  Show All →
                </button>
              </div>
              <RecentContent maxContent={3} />
            </div>
          </div>
        )}
        </main>

        {/* Footer */}
        <footer className="mt-16 text-center text-sm text-muted-foreground">
          <p>Powered by YouTube Data API & Google Gemini AI</p>
        </footer>
      </div>

      {/* Authentication Modal */}
      <AuthModal 
        isOpen={showAuthModal} 
        onClose={() => setShowAuthModal(false)}
        onAuthSuccess={performSearch}
      />
    </div>
  );
}
