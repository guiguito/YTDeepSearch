'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Header } from '@/components/Header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Search, BarChart, MessageSquare, PenLine, FileText, Sparkles } from 'lucide-react';
import { useApp, ModelId } from '@/lib/context/AppContext';
import { ModelSelector } from '@/components/ModelSelector';
import { Card } from '@/components/ui/card';

// Tab components (will be created/imported)
import { SelectionTab } from '@/components/workspace/SelectionTab';
import { InsightsTab } from '@/components/create/InsightsTab';
import { ChatTab } from '@/components/create/ChatTab';
import { WriteTab } from '@/components/workspace/WriteTab';
import { ContentCreatedTab } from '@/components/workspace/ContentCreatedTab';
import { useAuth } from '@/lib/context/AuthContext';

type TabValue = 'selection' | 'insights' | 'chat' | 'write' | 'content';

function WorkspaceContent() {
  const searchParams = useSearchParams();
  const { 
    selectedVideos, 
    topic, 
    currentProjectId,
    currentProjectName,
    selectedModel: globalModel, 
    setSelectedModel,
    isSearching,
  } = useApp();
  const { isAdmin } = useAuth();
  
  const [localModel, setLocalModel] = useState<ModelId>(globalModel);
  
  // Get tab from URL or default to 'selection'
  const initialTab = (searchParams.get('tab') as TabValue) || 'selection';
  const [activeTab, setActiveTab] = useState<TabValue>(initialTab);

  // Sync activeTab with URL changes (for when navigating from Edit button)
  useEffect(() => {
    const tabFromUrl = (searchParams.get('tab') as TabValue) || 'selection';
    if (tabFromUrl !== activeTab) {
      setActiveTab(tabFromUrl);
    }
  }, [searchParams, activeTab]);

  // Sync localModel with globalModel
  useEffect(() => {
    setLocalModel(globalModel);
  }, [globalModel]);

  // Update URL when tab changes
  const handleTabChange = (value: string) => {
    const tab = value as TabValue;
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.pushState({}, '', url.toString());
  };

  // Only lock other tabs while an initial search is running and there is
  // no selection yet. Once any videos are selected, tabs stay enabled.
  const lockTabs = isSearching && selectedVideos.length === 0;

  const tabConfig = [
    { value: 'selection', label: 'Selection', icon: Search, disabled: false },
    { value: 'insights', label: 'Insights', icon: BarChart, disabled: lockTabs },
    { value: 'chat', label: 'Chat', icon: MessageSquare, disabled: lockTabs },
    { value: 'write', label: 'Write', icon: PenLine, disabled: lockTabs },
    { value: 'content', label: 'Content Created', icon: FileText, disabled: lockTabs },
  ] as const;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <Header />
      
      {/* Top Bar with Breadcrumbs and Model Selector */}
      <div className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-16 z-10">
        <div className="max-w-7xl mx-auto px-4 py-3">
          {/* Breadcrumbs */}
          <div className="mb-3">
            <Breadcrumbs
              items={[
                { label: 'Home', href: '/' },
                { label: currentProjectName || topic || 'Workspace' },
              ]}
            />
          </div>
          
          {/* Project Info and Model Selector */}
          <div className="flex items-center justify-between">
            <div>
              {topic && (
                <>
                  <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight">{topic}</h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedVideos.length} video{selectedVideos.length !== 1 ? 's' : ''} selected
                  </p>
                </>
              )}
            </div>
            <div className="flex items-center gap-3">
              {/* Model choice is admin-only; everyone else runs on Flash. The
                  server enforces this independently — see lib/api/auth.ts. */}
              {isAdmin && (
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
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content with Tabs */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">
        {/* Search In Progress Notice */}
        {isSearching && (
          <Card className="mb-4 p-3 bg-blue-50 dark:bg-blue-950/20 border-blue-200">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 animate-pulse" />
              <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                Search in progress... Other tabs will be available once the search completes.
              </span>
            </div>
          </Card>
        )}
        
        <Tabs value={activeTab} onValueChange={handleTabChange} className="h-full flex flex-col">
          {/* Tab Navigation */}
          <TabsList className="grid w-full grid-cols-5 mb-6 h-auto">
            {tabConfig.map(({ value, label, icon: Icon, disabled }) => (
              <TabsTrigger 
                key={value} 
                value={value}
                disabled={disabled}
                className="gap-2 py-3 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground disabled:opacity-50 disabled:cursor-not-allowed"
                title={disabled ? 'Available after search completes' : ''}
              >
                <Icon className="w-4 h-4" strokeWidth={1.5} />
                <span className="hidden sm:inline">{label}</span>
              </TabsTrigger>
            ))}
          </TabsList>

          {/* Tab Content */}
          <TabsContent value="selection" className="flex-1 mt-0">
            <SelectionTab />
          </TabsContent>

          <TabsContent value="insights" className="flex-1 mt-0">
            {selectedVideos.length > 0 ? (
              <InsightsTab selectedVideos={selectedVideos} topic={topic} />
            ) : (
              <EmptyState 
                icon={BarChart}
                title="No Videos Selected"
                description="Select videos in the Selection tab first to view insights."
                action={{ label: 'Go to Selection', onClick: () => handleTabChange('selection') }}
              />
            )}
          </TabsContent>

          <TabsContent value="chat" className="flex-1 mt-0">
            {selectedVideos.length > 0 ? (
              <div className="h-[calc(100vh-320px)]">
                <ChatTab 
                  key={currentProjectId || 'chat'}
                  selectedVideos={selectedVideos}
                  topic={topic}
                  modelId={localModel}
                />
              </div>
            ) : (
              <EmptyState 
                icon={MessageSquare}
                title="No Videos Selected"
                description="Select videos in the Selection tab first to start chatting."
                action={{ label: 'Go to Selection', onClick: () => handleTabChange('selection') }}
              />
            )}
          </TabsContent>

          <TabsContent value="write" className="flex-1 mt-0">
            {selectedVideos.length > 0 || searchParams.get('editContentId') ? (
              <WriteTab 
                selectedVideos={selectedVideos}
                topic={topic}
                modelId={localModel}
                projectId={currentProjectId}
              />
            ) : (
              <EmptyState 
                icon={PenLine}
                title="No Videos Selected"
                description="Select videos in the Selection tab first to generate content."
                action={{ label: 'Go to Selection', onClick: () => handleTabChange('selection') }}
              />
            )}
          </TabsContent>

          <TabsContent value="content" className="flex-1 mt-0">
            {currentProjectId ? (
              <ContentCreatedTab projectId={currentProjectId} />
            ) : (
              <EmptyState 
                icon={FileText}
                title="No Project Yet"
                description="Select videos to create a project, then generate content to see it here."
                action={{ label: 'Go to Selection', onClick: () => handleTabChange('selection') }}
              />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// Empty state component
function EmptyState({ 
  icon: Icon, 
  title, 
  description, 
  action 
}: { 
  icon: React.ElementType; 
  title: string; 
  description: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <Card className="p-12 text-center border-dashed border-muted-foreground/30 bg-muted/30">
      <div className="text-center space-y-4">
        <Icon className="w-16 h-16 mx-auto text-muted-foreground" strokeWidth={1.5} />
        <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
        <p className="text-muted-foreground max-w-md mx-auto">{description}</p>
        {action && (
          <button 
            onClick={action.onClick}
            className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
          >
            {action.label}
          </button>
        )}
      </div>
    </Card>
  );
}

export default function WorkspacePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
        <div className="text-center space-y-4">
          <Sparkles className="w-12 h-12 mx-auto text-primary animate-pulse" strokeWidth={1.5} />
          <p className="text-muted-foreground">Loading workspace...</p>
        </div>
      </div>
    }>
      <WorkspaceContent />
    </Suspense>
  );
}
