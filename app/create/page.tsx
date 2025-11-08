'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useApp, ModelId } from '@/lib/context/AppContext';
import { Header } from '@/components/Header';
import { ModelSelector } from '@/components/ModelSelector';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, MessageSquare, Sparkles, BarChart } from 'lucide-react';
import { ChatTab } from '@/components/create/ChatTab';
import { GenerateTab } from '@/components/create/GenerateTab';
import { InsightsTab } from '@/components/create/InsightsTab';

type TabValue = 'chat' | 'generate' | 'insights';

function CreatePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedVideos, topic, selectedModel: globalModel, setSelectedModel, currentProjectId } = useApp();
  const [localModel, setLocalModel] = useState<ModelId>(globalModel);
  
  // Get initial tab from URL query param or default to 'chat'
  const initialTab = (searchParams.get('tab') as TabValue) || 'chat';
  const [activeTab, setActiveTab] = useState<TabValue>(initialTab);

  // Sync localModel with globalModel when it changes
  useEffect(() => {
    setLocalModel(globalModel);
  }, [globalModel]);

  // Update URL when tab changes
  const handleTabChange = (value: string) => {
    const tab = value as TabValue;
    setActiveTab(tab);
    // Update URL without page reload
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.pushState({}, '', url.toString());
  };

  if (selectedVideos.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-8">
        <div className="max-w-4xl mx-auto">
          <Button variant="ghost" onClick={() => router.push('/dashboard')} className="gap-2 mb-6">
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </Button>
          <Card className="p-8">
            <div className="text-center space-y-4">
              <Sparkles className="w-16 h-16 mx-auto text-muted-foreground" />
              <h2 className="text-2xl font-bold">No Videos Selected</h2>
              <p className="text-muted-foreground">
                Please select some videos from the dashboard first to start creating content, chatting, or viewing insights.
              </p>
              <Button onClick={() => router.push('/dashboard')}>
                Go to Dashboard
              </Button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <Header />
      
      {/* Top Bar with Model Selector */}
      <div className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-16 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button variant="ghost" onClick={() => router.push('/dashboard')} className="gap-2">
                <ArrowLeft className="w-4 h-4" />
                Back
              </Button>
              <div>
                <h2 className="text-lg font-semibold">{topic}</h2>
                <p className="text-sm text-muted-foreground">
                  {selectedVideos.length} video{selectedVideos.length !== 1 ? 's' : ''} selected
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-xs text-muted-foreground mb-1">AI Model</div>
                <ModelSelector 
                  selectedModel={localModel}
                  onModelChange={(model) => {
                    setLocalModel(model);
                    setSelectedModel(model);
                  }}
                  label="AI Model"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content with Tabs */}
      <div className="flex-1 max-w-6xl mx-auto w-full px-4 py-6">
        <Tabs value={activeTab} onValueChange={handleTabChange} className="h-full flex flex-col">
          <TabsList className="grid w-full max-w-md mx-auto grid-cols-3 mb-6">
            <TabsTrigger value="chat" className="gap-2">
              <MessageSquare className="w-4 h-4" />
              Chat
            </TabsTrigger>
            <TabsTrigger value="generate" className="gap-2">
              <Sparkles className="w-4 h-4" />
              Generate
            </TabsTrigger>
            <TabsTrigger value="insights" className="gap-2">
              <BarChart className="w-4 h-4" />
              Insights
            </TabsTrigger>
          </TabsList>

          <TabsContent value="chat" className="flex-1 mt-0">
            <div className="h-[calc(100vh-280px)]">
              <ChatTab 
                selectedVideos={selectedVideos}
                topic={topic}
                modelId={localModel}
              />
            </div>
          </TabsContent>

          <TabsContent value="generate" className="flex-1 mt-0">
            <GenerateTab 
              selectedVideos={selectedVideos}
              topic={topic}
              modelId={localModel}
              projectId={currentProjectId}
            />
          </TabsContent>

          <TabsContent value="insights" className="flex-1 mt-0">
            <InsightsTab 
              selectedVideos={selectedVideos}
              topic={topic}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

export default function CreatePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
        <div className="text-center space-y-4">
          <Sparkles className="w-12 h-12 mx-auto text-primary animate-pulse" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    }>
      <CreatePageContent />
    </Suspense>
  );
}
