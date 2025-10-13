'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, ModelId } from '@/lib/context/AppContext';
import { Header } from '@/components/Header';
import { ModelSelector } from '@/components/ModelSelector';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft, 
  Download, 
  Sparkles, 
  FileText, 
  Edit, 
  Eye,
  Share2,
  Copy,
  Check
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { CONTENT_TYPES, ContentType, suggestContentTypes } from '@/lib/ai/contentTypes';
import { exportToPDF, exportToDocx, exportToMarkdown } from '@/lib/utils/exportUtils';

interface GeneratedContent {
  contentTypeId: string;
  content: string;
  generatedAt: Date;
}

export default function GeneratePage() {
  const router = useRouter();
  const { selectedVideos, topic, selectedModel: globalModel, setSelectedModel } = useApp();
  const [localModel, setLocalModel] = useState<ModelId>(globalModel);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string>();
  
  // Content management
  const [generatedContents, setGeneratedContents] = useState<GeneratedContent[]>([]);
  const [activeContentIndex, setActiveContentIndex] = useState(0);
  const [suggestedTypes, setSuggestedTypes] = useState<ContentType[]>([]);
  
  // View mode
  const [isEditMode, setIsEditMode] = useState(false);
  const [editedContent, setEditedContent] = useState('');
  
  // Sharing
  const [copied, setCopied] = useState(false);
  
  // Load suggested content types
  useEffect(() => {
    if (topic && selectedVideos.length > 0) {
      const suggestions = suggestContentTypes(topic, selectedVideos.length);
      setSuggestedTypes(suggestions);
    }
  }, [topic, selectedVideos.length]);

  const activeContent = generatedContents[activeContentIndex];
  
  const generateContent = async (contentType: ContentType) => {
    if (selectedVideos.length === 0) return;

    setIsGenerating(true);
    setError(undefined);

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videos: selectedVideos,
          topic,
          format: 'markdown',
          contentType: contentType.id,
          modelId: localModel,
        }),
      });

      const data = await response.json();

      if (!data.success) {
        const errorMsg = data.error?.message || 'Failed to generate content';
        console.error('API Error:', data.error);
        throw new Error(errorMsg);
      }

      const newContent: GeneratedContent = {
        contentTypeId: contentType.id,
        content: data.data.content,
        generatedAt: new Date(),
      };
      
      setGeneratedContents(prev => [...prev, newContent]);
      setActiveContentIndex(generatedContents.length);
      setEditedContent(data.data.content);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
      console.error('Generation error:', err);
      console.error('Error details:', { err, selectedModel, selectedVideos: selectedVideos.length });
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadMarkdown = async () => {
    if (!activeContent) return;
    const content = isEditMode ? editedContent : activeContent.content;
    const contentType = CONTENT_TYPES.find(ct => ct.id === activeContent.contentTypeId);
    const filename = `${topic || contentType?.name || 'content'}.md`;
    
    await exportToMarkdown(content, {
      title: topic || contentType?.name,
      filename,
    });
  };
  
  const downloadPDF = async () => {
    if (!activeContent) return;
    const content = isEditMode ? editedContent : activeContent.content;
    const contentType = CONTENT_TYPES.find(ct => ct.id === activeContent.contentTypeId);
    const filename = `${topic || contentType?.name || 'content'}.pdf`;
    
    await exportToPDF(content, {
      title: topic || contentType?.name,
      filename,
    });
  };
  
  const downloadDOCX = async () => {
    if (!activeContent) return;
    const content = isEditMode ? editedContent : activeContent.content;
    const contentType = CONTENT_TYPES.find(ct => ct.id === activeContent.contentTypeId);
    const filename = `${topic || contentType?.name || 'content'}.docx`;
    
    await exportToDocx(content, {
      title: topic || contentType?.name,
      filename,
    });
  };
  
  const copyToClipboard = async () => {
    if (!activeContent) return;
    const content = isEditMode ? editedContent : activeContent.content;
    
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };
  
  const shareToTwitter = () => {
    if (!activeContent) return;
    const text = `Check out this content about ${topic}`;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };
  
  const shareToLinkedIn = () => {
    if (!activeContent) return;
    const url = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}`;
    window.open(url, '_blank');
  };
  
  const shareToFacebook = () => {
    if (!activeContent) return;
    const url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}`;
    window.open(url, '_blank');
  };
  
  const toggleEditMode = () => {
    if (!isEditMode && activeContent) {
      setEditedContent(activeContent.content);
    }
    setIsEditMode(!isEditMode);
  };
  
  const saveEdits = () => {
    if (activeContent) {
      const updated = [...generatedContents];
      updated[activeContentIndex] = {
        ...activeContent,
        content: editedContent,
      };
      setGeneratedContents(updated);
      setIsEditMode(false);
    }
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
              <FileText className="w-16 h-16 mx-auto text-muted-foreground" />
              <h2 className="text-2xl font-bold">No Videos Selected</h2>
              <p className="text-muted-foreground">
                Please select some videos from the dashboard first.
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
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900">
      <Header />
      <div className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-16 z-10">
        <div className="max-w-6xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <Button variant="ghost" onClick={() => router.push('/dashboard')} className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
            {activeContent && (
              <div className="flex items-center gap-2">
                {/* View/Edit Toggle */}
                <Button 
                  onClick={toggleEditMode} 
                  variant={isEditMode ? 'default' : 'outline'} 
                  size="sm"
                  className="gap-2"
                >
                  {isEditMode ? <><Eye className="w-4 h-4" /> Preview</> : <><Edit className="w-4 h-4" /> Edit</>}
                </Button>
                
                {isEditMode && (
                  <Button onClick={saveEdits} size="sm" className="gap-2">
                    <Check className="w-4 h-4" />
                    Save
                  </Button>
                )}
                
                {/* Export Dropdown */}
                <div className="flex gap-1">
                  <Button onClick={downloadMarkdown} variant="outline" size="sm" className="gap-2">
                    <Download className="w-4 h-4" />
                    MD
                  </Button>
                  <Button onClick={downloadPDF} variant="outline" size="sm">
                    PDF
                  </Button>
                  <Button onClick={downloadDOCX} variant="outline" size="sm">
                    DOCX
                  </Button>
                </div>
                
                {/* Copy Button */}
                <Button 
                  onClick={copyToClipboard} 
                  variant="outline" 
                  size="sm"
                  className="gap-2"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copied!' : 'Copy'}
                </Button>
                
                {/* Share Dropdown */}
                <div className="relative group">
                  <Button variant="outline" size="sm" className="gap-2">
                    <Share2 className="w-4 h-4" />
                    Share
                  </Button>
                  <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-800 rounded-md shadow-lg border hidden group-hover:block z-50">
                    <button 
                      onClick={shareToTwitter}
                      className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm"
                    >
                      𝕏 Twitter
                    </button>
                    <button 
                      onClick={shareToLinkedIn}
                      className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm"
                    >
                      💼 LinkedIn
                    </button>
                    <button 
                      onClick={shareToFacebook}
                      className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm"
                    >
                      📘 Facebook
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        {/* Header Info */}
        <Card className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold mb-2">Generate Content</h1>
              <p className="text-muted-foreground mb-2">
                Topic: <span className="font-semibold">{topic}</span>
              </p>
              <p className="text-sm text-muted-foreground">
                {selectedVideos.length} video{selectedVideos.length !== 1 ? 's' : ''} selected
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right mr-2">
                <div className="text-xs text-muted-foreground mb-1">AI Model for Generation</div>
                <ModelSelector 
                  selectedModel={localModel}
                  onModelChange={(model) => {
                    setLocalModel(model);
                    setSelectedModel(model);
                  }}
                  label="Content Generation Model"
                />
              </div>
              {generatedContents.length > 0 && (
                <Badge variant="secondary" className="text-lg px-4 py-2">
                  {generatedContents.length} generated
                </Badge>
              )}
            </div>
          </div>
        </Card>

        {/* Content Type Selector */}
        {generatedContents.length === 0 && !isGenerating && (
          <Card className="p-6">
            <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-yellow-500" />
              What would you like to create?
            </h2>
            
            {/* Suggested Types */}
            <div className="mb-6">
              <h3 className="text-sm font-medium text-muted-foreground mb-3">Suggested for your content:</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {suggestedTypes.map((type) => (
                  <button
                    key={type.id}
                    onClick={() => generateContent(type)}
                    className="text-left p-4 border-2 rounded-lg hover:border-primary hover:bg-primary/5 transition-all"
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-2xl">{type.icon}</span>
                      <div className="flex-1">
                        <h4 className="font-semibold mb-1">{type.name}</h4>
                        <p className="text-sm text-muted-foreground">{type.description}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
            
            {/* All Types by Category */}
            <div className="space-y-4">
              <h3 className="text-sm font-medium text-muted-foreground">Or choose from all options:</h3>
              
              {/* Social Media */}
              <div>
                <h4 className="text-sm font-medium mb-2">Social Media Posts</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {CONTENT_TYPES.filter(ct => ct.category === 'social').map((type) => (
                    <Button
                      key={type.id}
                      onClick={() => generateContent(type)}
                      variant="outline"
                      className="justify-start h-auto py-3"
                    >
                      <span className="text-xl mr-2">{type.icon}</span>
                      <span className="text-sm">{type.name}</span>
                    </Button>
                  ))}
                </div>
              </div>
              
              {/* Articles */}
              <div>
                <h4 className="text-sm font-medium mb-2">Articles & Tutorials</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {CONTENT_TYPES.filter(ct => ct.category === 'article').map((type) => (
                    <Button
                      key={type.id}
                      onClick={() => generateContent(type)}
                      variant="outline"
                      className="justify-start h-auto py-3"
                    >
                      <span className="text-xl mr-2">{type.icon}</span>
                      <span className="text-sm">{type.name}</span>
                    </Button>
                  ))}
                </div>
              </div>
              
              {/* Reports */}
              <div>
                <h4 className="text-sm font-medium mb-2">Reports & Analysis</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {CONTENT_TYPES.filter(ct => ct.category === 'academic' || ct.category === 'report').map((type) => (
                    <Button
                      key={type.id}
                      onClick={() => generateContent(type)}
                      variant="outline"
                      className="justify-start h-auto py-3"
                    >
                      <span className="text-xl mr-2">{type.icon}</span>
                      <span className="text-sm">{type.name}</span>
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        )}

        {isGenerating && (
          <Card className="p-8">
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2 mb-6">
                <Sparkles className="w-6 h-6 text-primary animate-pulse" />
                <span className="text-lg font-medium">Generating...</span>
              </div>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-32 w-full mt-6" />
            </div>
          </Card>
        )}

        {error && (
          <Card className="p-6 bg-destructive/10 border-destructive/20">
            <div className="space-y-3">
              <h3 className="font-semibold text-destructive flex items-center gap-2">
                <span className="text-xl">⚠️</span>
                Generation Failed
              </h3>
              <p className="text-destructive">{error}</p>
              <details className="text-sm text-muted-foreground">
                <summary className="cursor-pointer hover:underline">Troubleshooting tips</summary>
                <ul className="list-disc list-inside mt-2 space-y-1">
                  <li>Check that your GOOGLE_AI_API_KEY is set in .env.local</li>
                  <li>Verify you have selected videos and entered a topic</li>
                  <li>Try using a different model (switch in header)</li>
                  <li>Check the browser console for detailed error messages</li>
                </ul>
              </details>
              <Button onClick={() => setError(undefined)} variant="outline" className="mt-4">
                Dismiss
              </Button>
            </div>
          </Card>
        )}

        {/* Content Switcher */}
        {generatedContents.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-sm font-medium text-muted-foreground shrink-0">Generated Content:</span>
              {generatedContents.map((content, index) => {
                const contentType = CONTENT_TYPES.find(ct => ct.id === content.contentTypeId);
                return (
                  <Button
                    key={index}
                    onClick={() => setActiveContentIndex(index)}
                    variant={index === activeContentIndex ? 'default' : 'outline'}
                    size="sm"
                    className="shrink-0"
                  >
                    <span className="mr-2">{contentType?.icon}</span>
                    {contentType?.name}
                  </Button>
                );
              })}
              <Button
                onClick={() => setGeneratedContents([])}
                variant="ghost"
                size="sm"
                className="ml-auto shrink-0"
              >
                Generate Another
              </Button>
            </div>
          </Card>
        )}

        {/* Content Display */}
        {activeContent && !isGenerating && (
          <Card className="p-8">
            {isEditMode ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-medium text-muted-foreground">Edit Mode</h3>
                  <div className="flex gap-2">
                    <Button onClick={() => setIsEditMode(false)} variant="outline" size="sm">
                      Cancel
                    </Button>
                    <Button onClick={saveEdits} size="sm">
                      Save Changes
                    </Button>
                  </div>
                </div>
                <textarea
                  value={editedContent}
                  onChange={(e) => setEditedContent(e.target.value)}
                  className="w-full min-h-[500px] p-4 border rounded-lg font-mono text-sm bg-white dark:bg-slate-900"
                  placeholder="Enter markdown content..."
                />
              </div>
            ) : (
              <div className="markdown-content">
                <ReactMarkdown>{activeContent.content}</ReactMarkdown>
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
