'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { ModelId } from '@/lib/context/AppContext';
import { SelectedVideo, CreateGeneratedContentData, ContentVersion, Illustration } from '@/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import {
  Download, 
  Sparkles, 
  Edit, 
  Eye,
  Share2,
  Copy,
  Check,
  FileText,
  RefreshCw,
  History,
  RotateCcw,
  ImagePlus, Loader2 } from 'lucide-react';
import { CitedMarkdown, toCitationSources, CitationSource } from '@/components/content/CitedMarkdown';
import { Input } from '@/components/ui/input';
import { CONTENT_TYPES, ContentType, suggestContentTypes, resolveContentType } from '@/lib/ai/contentTypes';
import { exportToPDF, exportToDocx, exportToMarkdown } from '@/lib/utils/exportUtils';
import { useGeneratedContent } from '@/hooks/useGeneratedContent';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { ContentTypeDialog } from './ContentTypeDialog';
import { toast } from 'sonner';
import { IllustrationModal } from '@/components/content/IllustrationModal';
import { IllustrationGallery } from '@/components/content/IllustrationGallery';
import { useAuth } from '@/lib/context/AuthContext';
import { apiFetch, apiErrorMessage } from '@/lib/api/client';

interface GeneratedContent {
  contentTypeId: string;
  content: string;
  generatedAt: Date;
  /**
   * The selection as it was when this was generated, in the order the model was
   * given it. Citations are numbered against THIS, not against whatever is
   * selected later — otherwise adding a video before saving silently repoints
   * every [n] at the wrong source.
   */
  sources?: CitationSource[];
  versions?: Array<{
    version: number;
    content: string;
    createdAt: number;
  }>;
  currentVersion?: number;
  illustrations?: Illustration[];
  defaultIllustrationId?: string;
}

interface WriteTabProps {
  selectedVideos: SelectedVideo[];
  topic: string;
  modelId: ModelId;
  projectId?: string | null;
}

export function WriteTab({ selectedVideos, topic, modelId, projectId }: WriteTabProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const editContentId = searchParams.get('editContentId');
  const activeTab = searchParams.get('tab');
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string>();
  
  // Content management
  const [generatedContents, setGeneratedContents] = useState<GeneratedContent[]>([]);
  const [activeContentIndex, setActiveContentIndex] = useState(0);
  const [suggestedTypes, setSuggestedTypes] = useState<ContentType[]>([]);
  
  // Streaming state
  const [streamingContent, setStreamingContent] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState(false);
  const streamingContentRef = useRef<HTMLDivElement>(null);
  
  // Refinement
  const [refineInput, setRefineInput] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [refiningContent, setRefiningContent] = useState('');

  // View mode
  const [isEditMode, setIsEditMode] = useState(false);
  const [editedContent, setEditedContent] = useState('');
  
  // Sharing
  const [copied, setCopied] = useState(false);
  
  // Version history
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  
  // Save to Content Created functionality
  const { saveContent, getContent, updateContent } = useGeneratedContent();
  const [isSaving, setIsSaving] = useState(false);
  const [savedContentIds, setSavedContentIds] = useState<Set<number>>(new Set());
  const [loadedContentId, setLoadedContentId] = useState<string | null>(null);
  
  // User preferences for personalization
  const { preferences } = useUserPreferences();
  
  // Content type dialog state
  const [selectedContentType, setSelectedContentType] = useState<ContentType | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  
  // Illustration modal state
  const [showIllustrationModal, setShowIllustrationModal] = useState(false);
  const { user } = useAuth();
  
  // Track if we've already loaded this content to prevent duplicate toast
  const loadedContentIdRef = useRef<string | null>(null);
  const hasShownToastRef = useRef<boolean>(false);

  const removeEditContentIdFromUrl = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    if (!params.has('editContentId')) {
      return;
    }

    params.delete('editContentId');
    if (!params.get('tab')) {
      params.set('tab', 'write');
    }

    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);
  
  // Load content for editing if editContentId is present
  useEffect(() => {
    const loadContentForEdit = async () => {
      // Skip if no editContentId or already loaded this content
      if (!editContentId || editContentId === loadedContentIdRef.current) {
        return;
      }
      
      // Reset toast flag when loading new content
      hasShownToastRef.current = false;
      
      try {
        const content = await getContent(editContentId);
        if (content) {
          // Prefer the exact id stored at generation time; older documents only
          // carry the coarse bucket, which resolveContentType maps as best it can.
          const contentTypeId = resolveContentType(content)?.id || 'blog-post';

          // Convert to local GeneratedContent format
          const localContent: GeneratedContent = {
            contentTypeId,
            content: content.content,
            generatedAt: new Date(content.createdAt),
            versions: content.versions || [{
              version: 1,
              content: content.content,
              createdAt: content.createdAt,
            }],
            currentVersion: content.currentVersion || 1,
            illustrations: content.illustrations || [],
            defaultIllustrationId: content.defaultIllustrationId,
          };
          
          setGeneratedContents([localContent]);
          setActiveContentIndex(0);
          setEditedContent(content.content);
          setIsEditMode(true);
          setLoadedContentId(editContentId); // Track which content is loaded

          // Mark as loaded
          loadedContentIdRef.current = editContentId;

          // Only show toast once
          if (!hasShownToastRef.current) {
            toast.info('Content loaded for editing');
            hasShownToastRef.current = true;
          }

          // Once loaded, remove editContentId from URL to avoid re-triggering edit mode
          removeEditContentIdFromUrl();
        }
      } catch (error) {
        console.error('Error loading content for edit:', error);
        toast.error('Failed to load content');
      }
    };
    
    loadContentForEdit();
  }, [editContentId, getContent, removeEditContentIdFromUrl]);

  // If user navigates away from Write tab, exit edit mode for current content
  useEffect(() => {
    if (activeTab !== 'write' && isEditMode) {
      setIsEditMode(false);
      removeEditContentIdFromUrl();
    }
  }, [activeTab, isEditMode, removeEditContentIdFromUrl]);

  // Load suggested content types
  useEffect(() => {
    if (topic && selectedVideos.length > 0) {
      const suggestions = suggestContentTypes(topic, selectedVideos.length);
      setSuggestedTypes(suggestions);
    }
  }, [topic, selectedVideos.length]);

  // Auto-scroll to bottom when streaming content updates
  useEffect(() => {
    if (isStreaming && streamingContentRef.current) {
      streamingContentRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [streamingContent, isStreaming]);
  
  // Reset state when component unmounts
  useEffect(() => {
    return () => {
      // Cleanup on unmount
      loadedContentIdRef.current = null;
      hasShownToastRef.current = false;
    };
  }, []);

  const activeContent = generatedContents[activeContentIndex];
  const activeContentType = activeContent ? CONTENT_TYPES.find(ct => ct.id === activeContent.contentTypeId) : null;

  const refreshIllustrations = useCallback(async () => {
    if (!loadedContentId) return;

    try {
      const latest = await getContent(loadedContentId);
      if (!latest) return;

      setGeneratedContents(prev => {
        if (!prev[activeContentIndex]) return prev;
        const updated = [...prev];
        updated[activeContentIndex] = {
          ...updated[activeContentIndex],
          illustrations: latest.illustrations || [],
          defaultIllustrationId: latest.defaultIllustrationId,
        };
        return updated;
      });
    } catch (error) {
      console.error('Error refreshing illustrations:', error);
      toast.error('Failed to refresh illustrations');
    }
  }, [activeContentIndex, getContent, loadedContentId]);
  
  // Debug content type resolution
  useEffect(() => {
    if (activeContent) {
    }
  }, [activeContent, activeContentType]);
  
  const handleContentTypeClick = (contentType: ContentType) => {
    setSelectedContentType(contentType);
    setIsDialogOpen(true);
  };
  
  const generateContent = async (contentType: ContentType, customInstructions?: string) => {
    if (selectedVideos.length === 0) return;

    setIsGenerating(true);
    setIsStreaming(true);
    setStreamingContent('');
    setError(undefined);

    try {
      const response = await apiFetch('/api/generate/stream', {
        method: 'POST',
        body: JSON.stringify({
          videos: selectedVideos,
          topic,
          format: 'markdown',
          contentType: contentType.id,
          modelId,
          customInstructions,
          personalization: preferences?.identity || preferences?.writingStyle ? {
            identity: preferences.identity,
            writingStyle: preferences.writingStyle,
          } : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(await apiErrorMessage(response, 'Failed to generate content'));
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulatedContent = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split('\n').filter(line => line.trim());

          for (const line of lines) {
            try {
              const data = JSON.parse(line);
              
              if (data.type === 'chunk') {
                accumulatedContent += data.content;
                setStreamingContent(accumulatedContent);
              } else if (data.type === 'error') {
                throw new Error(data.message);
              } else if (data.type === 'done') {
                // Streaming complete
                const newContent: GeneratedContent = {
                  contentTypeId: contentType.id,
                  content: accumulatedContent,
                  generatedAt: new Date(),
                  sources: toCitationSources(selectedVideos),
                  versions: [{
                    version: 1,
                    content: accumulatedContent,
                    createdAt: Date.now(),
                  }],
                  currentVersion: 1,
                };
                
                setGeneratedContents(prev => [...prev, newContent]);
                const newIndex = generatedContents.length;
                setActiveContentIndex(newIndex);
                // Reset saved state for new content
                setSavedContentIds(prev => {
                  const newSet = new Set(prev);
                  newSet.delete(newIndex);
                  return newSet;
                });
                setEditedContent(accumulatedContent);
                setStreamingContent('');
              }
            } catch (parseError) {
              console.error('Error parsing stream chunk:', parseError);
            }
          }
        }
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
      console.error('Generation error:', err);
      console.error('Error details:', { err, modelId, selectedVideos: selectedVideos.length });
    } finally {
      setIsGenerating(false);
      setIsStreaming(false);
    }
  };

  const downloadMarkdown = async () => {
    if (!activeContent) return;
    const content = isEditMode ? editedContent : activeContent.content;
    const contentType = CONTENT_TYPES.find(ct => ct.id === activeContent.contentTypeId);
    const filename = `${topic || contentType?.name || 'content'}.md`;
    
    await exportToMarkdown(content, {
      title: topic || contentType?.name,
      sources: activeContent.sources ?? toCitationSources(selectedVideos),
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
      sources: activeContent.sources ?? toCitationSources(selectedVideos),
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
      sources: activeContent.sources ?? toCitationSources(selectedVideos),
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

  
  const toggleEditMode = () => {
    if (!isEditMode && activeContent) {
      setEditedContent(activeContent.content);
    }
    setIsEditMode(!isEditMode);
  };
  
  // Single write path for both manual edits and version restores: append a new
  // version locally, then persist if this content is already in the database.
  const persistContent = async (nextContent: string, successMessage: string) => {
    if (!activeContent) return;

    const currentVersions = activeContent.versions || [];
    const nextVersion = (activeContent.currentVersion || 1) + 1;

    const updated = [...generatedContents];
    updated[activeContentIndex] = {
      ...activeContent,
      content: nextContent,
      versions: [...currentVersions, { version: nextVersion, content: nextContent, createdAt: Date.now() }],
      currentVersion: nextVersion,
    };
    setGeneratedContents(updated);
    setIsEditMode(false);

    if (!loadedContentId) {
      // Not saved to the archive yet - the new version lives in local state only.
      // Still say so, or a refine looks like it did nothing.
      toast.success(`${successMessage} (not saved to the archive yet)`);
      return;
    }

    try {
      await updateContent(loadedContentId, { content: nextContent });
      toast.success(successMessage);
      removeEditContentIdFromUrl();
    } catch (error) {
      console.error('Error updating content in database:', error);
      toast.error('Failed to save changes');
    }
  };

  const REFINE_PRESETS = [
    { label: 'Shorter', instruction: 'Make it significantly shorter. Cut repetition and padding, keep every distinct point and its citation.' },
    { label: 'Longer', instruction: 'Expand it. Add depth and supporting detail from the sources, with citations for anything new.' },
    { label: 'More technical', instruction: 'Raise the technical level. Use precise terminology and keep the specifics rather than generalising.' },
    { label: 'Simpler', instruction: 'Make it easier to read. Plain language, shorter sentences, explain jargon on first use.' },
    { label: 'More examples', instruction: 'Add concrete examples from the source videos, each with a citation.' },
  ];

  /**
   * Rewrites the active document through the model and commits the result as a
   * new version. Deliberately separate from generateContent: that one appends a
   * new entry and computes its index from a stale closure, which would be wrong
   * here — a refine has to land on the document the user is looking at.
   */
  const refineContent = async (instruction: string) => {
    if (!activeContent || !instruction.trim() || isRefining || isGenerating) return;

    // Refine the text the user can actually see, so an open editor buffer is not
    // silently discarded.
    const base = isEditMode ? editedContent : activeContent.content;

    setIsRefining(true);
    setRefiningContent('');
    setError(undefined);

    try {
      const response = await apiFetch('/api/generate/stream', {
        method: 'POST',
        body: JSON.stringify({
          videos: selectedVideos,
          topic,
          format: 'markdown',
          contentType: activeContent.contentTypeId,
          modelId,
          refineInstruction: instruction,
          currentContent: base,
          personalization: preferences?.identity || preferences?.writingStyle ? {
            identity: preferences.identity,
            writingStyle: preferences.writingStyle,
          } : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(await apiErrorMessage(response, 'Failed to refine content'));
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulated = '';
      let truncated = false;

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          for (const line of decoder.decode(value, { stream: true }).split('\n').filter(l => l.trim())) {
            try {
              const data = JSON.parse(line);
              if (data.type === 'chunk') {
                accumulated += data.content;
                setRefiningContent(accumulated);
              } else if (data.type === 'error') {
                throw new Error(data.message);
              } else if (data.type === 'done') {
                truncated = !!data.truncated;
              }
            } catch (parseError) {
              console.error('Error parsing refine chunk:', parseError);
            }
          }
        }
      }

      if (!accumulated.trim()) throw new Error('The model returned nothing');

      if (truncated) {
        // Never quietly commit a half-document as a version.
        setError('The refined version was cut off before it finished. Nothing was saved — try a narrower instruction.');
        return;
      }

      setRefineInput('');
      await persistContent(accumulated, 'Refined');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to refine content';
      setError(message);
      toast.error(message);
    } finally {
      setIsRefining(false);
      setRefiningContent('');
    }
  };

  const saveEdits = async () => {
    await persistContent(editedContent, 'Changes saved to database');
  };
  
  // Restoring commits a new version whose content is the old one, so the button
  // does what it says rather than quietly seeding the editor and waiting for a save.
  const restoreVersion = async (version: number) => {
    if (!activeContent || !activeContent.versions) return;

    const versionToRestore = activeContent.versions.find(v => v.version === version);
    if (!versionToRestore) return;

    setEditedContent(versionToRestore.content);
    setShowVersionHistory(false);
    await persistContent(versionToRestore.content, `Restored version ${version}`);
  };
  
  const formatVersionDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };
  
  const generateNewVariant = async () => {
    if (!activeContentType) return;
    // Generate a new version/variant of the same content type
    handleContentTypeClick(activeContentType);
  };
  
  const resetToNewContent = () => {
    setGeneratedContents([]);
    setActiveContentIndex(0);
    setSavedContentIds(new Set());
    setIsEditMode(false);
    setShowVersionHistory(false);
  };
  
  const saveToContentCreated = async () => {
    if (!activeContent) return;
    
    setIsSaving(true);
    try {
      const contentType = CONTENT_TYPES.find(ct => ct.id === activeContent.contentTypeId);
      const content = isEditMode ? editedContent : activeContent.content;
      
      // Map content type ID to valid GeneratedContent type
      const typeMapping: Record<string, 'blog' | 'twitter' | 'linkedin' | 'report' | 'outline' | 'custom'> = {
        'blog-post': 'blog',
        'news-article': 'blog',
        'tutorial': 'blog',
        'twitter-thread': 'twitter',
        'linkedin-post': 'linkedin',
        'instagram-caption': 'custom',
        'comprehensive-report': 'report',
        'comparison-analysis': 'report',
        'research-summary': 'report',
        'executive-summary': 'outline',
      };
      
      const mappedType = typeMapping[contentType?.id || 'article'] || 'custom';

      const payload: CreateGeneratedContentData & {
        versions?: ContentVersion[];
        currentVersion?: number;
      } = {
        type: mappedType,
        contentTypeId: contentType?.id,
        title: `${contentType?.name || 'Content'}: ${topic}`,
        content,
        topic,
        // Generation-time sources, not the live selection — see GeneratedContent.sources.
        videoIds: (activeContent.sources ?? toCitationSources(selectedVideos)).map(src => src.videoId),
        sources: activeContent.sources ?? toCitationSources(selectedVideos),
        projectId: projectId || undefined,
      };

      if (activeContent.versions) {
        payload.versions = activeContent.versions;
        payload.currentVersion = activeContent.currentVersion;
      }

      const savedId = await saveContent(payload);
      
      // Store the content ID for illustration creation
      if (savedId) {
        setLoadedContentId(savedId);
        setGeneratedContents(prev => {
          if (!prev[activeContentIndex]) return prev;
          const updated = [...prev];
          updated[activeContentIndex] = {
            ...prev[activeContentIndex],
            illustrations: [],
            defaultIllustrationId: undefined,
          };
          return updated;
        });
      }
      
      // Mark this content as saved
      setSavedContentIds(prev => new Set(prev).add(activeContentIndex));
      
      toast.success('Content saved!', {
        description: 'You can view it in the Content Created page',
        action: {
          label: 'View Content',
          onClick: () => window.location.href = '/archive',
        },
      });
    } catch (error) {
      console.error('Error saving to archive:', error);
      toast.error('Failed to save content', {
        description: 'Please try again',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar for active content */}
      {activeContent && (
        <div className="flex items-center justify-between gap-2 pb-4 border-b">
          <div className="flex items-center gap-2">
            {/* Generate Another Content Button - top left */}
            <Button 
              onClick={resetToNewContent}
              variant="outline"
              size="sm"
              className="gap-2"
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
              Generate Another Content
            </Button>
          </div>
          
          <div className="flex items-center gap-2">
            {/* Version History Button */}
            {activeContent.versions && activeContent.versions.length > 1 && (
              <Button 
                onClick={() => setShowVersionHistory(!showVersionHistory)} 
                variant="outline" 
                size="sm"
                className="gap-2"
              >
                <History className="w-4 h-4" />
                History ({activeContent.versions.length})
              </Button>
            )}
            
            {/* Save Button */}
            <Button 
              onClick={saveToContentCreated} 
              disabled={isSaving || savedContentIds.has(activeContentIndex)}
              variant={savedContentIds.has(activeContentIndex) ? 'outline' : 'default'}
              size="sm"
              className="gap-2"
            >
              {savedContentIds.has(activeContentIndex) ? (
                <><Check className="w-4 h-4" strokeWidth={1.5} /> Saved</>
              ) : isSaving ? (
                <><FileText className="w-4 h-4 animate-pulse" strokeWidth={1.5} /> Saving...</>
              ) : (
                <><FileText className="w-4 h-4" strokeWidth={1.5} /> Save</>
              )}
            </Button>
            
            {/* View/Edit Toggle */}
            <Button 
              onClick={toggleEditMode} 
              variant={isEditMode ? 'default' : 'outline'} 
              size="sm"
              className="gap-2"
            >
              {isEditMode ? <><Eye className="w-4 h-4" strokeWidth={1.5} /> Preview</> : <><Edit className="w-4 h-4" strokeWidth={1.5} /> Edit</>}
            </Button>
            
            {/* Create Illustration Button */}
            <Button 
              onClick={() => {
                if (!savedContentIds.has(activeContentIndex) && !loadedContentId) {
                  toast.warning('Please save the content first before creating illustrations');
                  return;
                }
                if (!loadedContentId) {
                  toast.error('Content ID not available. Please save and reload the content.');
                  return;
                }
                setShowIllustrationModal(true);
              }}
              variant="outline" 
              size="sm"
              className="gap-2"
            >
              <ImagePlus className="w-4 h-4" strokeWidth={1.5} />
              Create Illustration
            </Button>
            
            {isEditMode && (
              <Button onClick={saveEdits} size="sm" className="gap-2">
                <Check className="w-4 h-4" strokeWidth={1.5} />
                Save Changes
              </Button>
            )}
          
            {/* Export Dropdown */}
            <div className="flex gap-1">
            <Button onClick={downloadMarkdown} variant="outline" size="sm" className="gap-2">
              <Download className="w-4 h-4" strokeWidth={1.5} />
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
            {copied ? <Check className="w-4 h-4" strokeWidth={1.5} /> : <Copy className="w-4 h-4" strokeWidth={1.5} />}
            {copied ? 'Copied!' : 'Copy'}
          </Button>
          
          {/* Share Dropdown */}
          <div className="relative group">
            <Button variant="outline" size="sm" className="gap-2">
              <Share2 className="w-4 h-4" strokeWidth={1.5} />
              Share
            </Button>
            <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-800 rounded-md shadow-lg border hidden group-hover:block z-50">
              <button 
                onClick={shareToTwitter}
                className="w-full text-left px-4 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm"
              >
                𝕏 Twitter
              </button>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Content Type Selector */}
      {generatedContents.length === 0 && !isGenerating && (
        <Card className="p-6">
          <h2 className="text-lg font-semibold tracking-tight mb-4 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-yellow-500" strokeWidth={1.5} />
            What would you like to create?
          </h2>
          
          {/* Suggested Types */}
          <div className="mb-6">
            <h3 className="text-sm font-medium text-muted-foreground mb-3">Suggested for your content:</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {suggestedTypes.map((type) => (
                <button
                  key={type.id}
                  onClick={() => handleContentTypeClick(type)}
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
                    onClick={() => handleContentTypeClick(type)}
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
                    onClick={() => handleContentTypeClick(type)}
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
                    onClick={() => handleContentTypeClick(type)}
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
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2">
                <Sparkles className="w-6 h-6 text-primary animate-pulse" />
                <span className="text-lg font-medium">Generating {isStreaming ? 'Live' : ''}...</span>
              </div>
              <Badge variant="secondary" className="animate-pulse">
                {isStreaming ? '🔴 Streaming' : 'Processing'}
              </Badge>
            </div>
            
            {/* Show streaming content if available */}
            {streamingContent ? (
              <div ref={streamingContentRef} className="markdown-content prose prose-slate max-w-none
                prose-headings:font-bold prose-headings:text-slate-900 dark:prose-headings:text-slate-100
                prose-h1:text-3xl prose-h1:mb-4 prose-h1:mt-6
                prose-h2:text-2xl prose-h2:mb-3 prose-h2:mt-5 prose-h2:pb-2 prose-h2:border-b prose-h2:border-slate-200 dark:prose-h2:border-slate-700
                prose-h3:text-xl prose-h3:mb-2 prose-h3:mt-4
                prose-p:text-slate-700 dark:prose-p:text-slate-300 prose-p:leading-relaxed prose-p:my-3
                prose-a:text-blue-600 dark:prose-a:text-blue-400 prose-a:no-underline hover:prose-a:underline
                prose-strong:text-slate-900 dark:prose-strong:text-slate-100 prose-strong:font-semibold
                prose-ul:my-4 prose-ul:list-disc prose-ul:pl-6
                prose-ol:my-4 prose-ol:list-decimal prose-ol:pl-6
                prose-li:my-1 prose-li:text-slate-700 dark:prose-li:text-slate-300
                prose-blockquote:border-l-4 prose-blockquote:border-blue-500 prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:my-4
                prose-code:bg-slate-100 dark:prose-code:bg-slate-800 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-sm
                prose-pre:bg-slate-100 dark:prose-pre:bg-slate-800 prose-pre:p-4 prose-pre:rounded-lg prose-pre:overflow-x-auto
                prose-table:border-collapse prose-table:w-full prose-table:my-6 prose-table:border prose-table:border-slate-300 dark:prose-table:border-slate-600
                prose-th:border prose-th:border-slate-400 dark:prose-th:border-slate-500 prose-th:bg-slate-100 dark:prose-th:bg-slate-800 prose-th:px-4 prose-th:py-2 prose-th:text-left prose-th:font-semibold
                prose-td:border prose-td:border-slate-300 dark:prose-td:border-slate-600 prose-td:px-4 prose-td:py-2
                prose-thead:border-b-2 prose-thead:border-slate-400 dark:prose-thead:border-slate-500
                min-h-[400px]">
                <CitedMarkdown content={streamingContent} sources={toCitationSources(selectedVideos)} />
                {isStreaming && (
                  <span className="inline-block w-2 h-4 ml-1 bg-primary animate-pulse" />
                )}
              </div>
            ) : (
              <>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-32 w-full mt-6" />
              </>
            )}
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

      {/* Version History Panel */}
      {activeContent && showVersionHistory && activeContent.versions && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <History className="w-5 h-5" />
              Version History
            </h3>
            <Button 
              onClick={() => setShowVersionHistory(false)} 
              variant="ghost" 
              size="sm"
            >
              Close
            </Button>
          </div>
          
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {[...activeContent.versions].reverse().map((version) => (
              <div 
                key={version.version}
                className={`p-4 border rounded-lg hover:border-primary transition-colors ${
                  version.version === activeContent.currentVersion 
                    ? 'border-primary bg-primary/5' 
                    : ''
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Badge variant={version.version === activeContent.currentVersion ? 'default' : 'outline'}>
                      Version {version.version}
                    </Badge>
                    {version.version === activeContent.currentVersion && (
                      <span className="text-xs text-muted-foreground">(Current)</span>
                    )}
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {formatVersionDate(version.createdAt)}
                  </span>
                </div>
                
                <div className="text-sm text-muted-foreground mb-3 line-clamp-2">
                  {version.content.substring(0, 150)}...
                </div>
                
                <div className="flex gap-2">
                  <Button 
                    onClick={() => {
                      setEditedContent(version.content);
                      setIsEditMode(false);
                      setShowVersionHistory(false);
                    }}
                    variant="outline" 
                    size="sm"
                    className="gap-2"
                  >
                    <Eye className="w-3 h-3" />
                    Preview
                  </Button>
                  
                  {version.version !== activeContent.currentVersion && (
                    <Button 
                      onClick={() => restoreVersion(version.version)}
                      variant="outline" 
                      size="sm"
                      className="gap-2"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restore
                    </Button>
                  )}
                </div>
              </div>
            ))}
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
              onClick={generateNewVariant}
              variant="outline"
              size="sm"
              className="ml-auto shrink-0 gap-2"
              disabled={isGenerating}
            >
              <RefreshCw className="w-4 h-4" />
              Generate a New Variant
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
                  <Button onClick={() => {
                    setIsEditMode(false);
                    removeEditContentIdFromUrl();
                  }} variant="outline" size="sm">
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
            <div className="space-y-6">
              {user && loadedContentId && (
                <IllustrationGallery
                  illustrations={activeContent.illustrations || []}
                  defaultIllustrationId={activeContent.defaultIllustrationId}
                  contentId={loadedContentId}
                  onUpdate={refreshIllustrations}
                />
              )}

              <div className="markdown-content prose prose-slate max-w-none
                prose-headings:font-bold prose-headings:text-slate-900 dark:prose-headings:text-slate-100
                prose-h1:text-3xl prose-h1:mb-4 prose-h1:mt-6
                prose-h2:text-2xl prose-h2:mb-3 prose-h2:mt-5 prose-h2:pb-2 prose-h2:border-b prose-h2:border-slate-200 dark:prose-h2:border-slate-700
                prose-h3:text-xl prose-h3:mb-2 prose-h3:mt-4
                prose-p:text-slate-700 dark:prose-p:text-slate-300 prose-p:leading-relaxed prose-p:my-3
                prose-a:text-blue-600 dark:prose-a:text-blue-400 prose-a:no-underline hover:prose-a:underline
                prose-strong:text-slate-900 dark:prose-strong:text-slate-100 prose-strong:font-semibold
                prose-ul:my-4 prose-ul:list-disc prose-ul:pl-6
                prose-ol:my-4 prose-ol:list-decimal prose-ol:pl-6
                prose-li:my-1 prose-li:text-slate-700 dark:prose-li:text-slate-300
                prose-blockquote:border-l-4 prose-blockquote:border-blue-500 prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:my-4
                prose-code:bg-slate-100 dark:prose-code:bg-slate-800 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-sm
                prose-pre:bg-slate-100 dark:prose-pre:bg-slate-800 prose-pre:p-4 prose-pre:rounded-lg prose-pre:overflow-x-auto
                prose-table:border-collapse prose-table:w-full prose-table:my-6 prose-table:border prose-table:border-slate-300 dark:prose-table:border-slate-600
                prose-th:border prose-th:border-slate-400 dark:prose-th:border-slate-500 prose-th:bg-slate-100 dark:prose-th:bg-slate-800 prose-th:px-4 prose-th:py-2 prose-th:text-left prose-th:font-semibold
                prose-td:border prose-td:border-slate-300 dark:prose-td:border-slate-600 prose-td:px-4 prose-td:py-2
                prose-thead:border-b-2 prose-thead:border-slate-400 dark:prose-thead:border-slate-500">
                <CitedMarkdown
                    content={isRefining && refiningContent ? refiningContent : activeContent.content}
                    sources={activeContent.sources ?? toCitationSources(selectedVideos)}
                    showLegend={!isRefining}
                  />
                {isRefining && (
                  <span className="inline-block w-2 h-4 ml-1 bg-primary animate-pulse" />
                )}
              </div>
            </div>
          )}

          {/* Refine: change the draft without starting over. */}
          {activeContent && (
            <div className="px-6 pb-6">
              <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mr-1">
                    Refine
                  </span>
                  {REFINE_PRESETS.map(preset => (
                    <Button
                      key={preset.label}
                      variant="outline"
                      size="sm"
                      disabled={isRefining || isGenerating}
                      onClick={() => refineContent(preset.instruction)}
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    value={refineInput}
                    onChange={(e) => setRefineInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        refineContent(refineInput);
                      }
                    }}
                    placeholder="or describe a change — e.g. 'rewrite the intro to lead with the cost argument'"
                    disabled={isRefining || isGenerating}
                  />
                  <Button
                    onClick={() => refineContent(refineInput)}
                    disabled={isRefining || isGenerating || !refineInput.trim()}
                  >
                    {isRefining ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" strokeWidth={1.5} />Refining</>
                    ) : (
                      'Apply'
                    )}
                  </Button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                  Refining saves the result as a new version — the current one stays in History.
                </p>
              </div>
            </div>
          )}
        </Card>
      )}
      
      {/* Content Type Dialog */}
      <ContentTypeDialog
        open={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        contentType={selectedContentType}
        onGenerate={(customInstructions) => {
          if (selectedContentType) {
            generateContent(selectedContentType, customInstructions);
          }
        }}
      />
      
      {/* Illustration Modal */}
      {user && loadedContentId && activeContent && (
        <IllustrationModal
          isOpen={showIllustrationModal}
          onClose={() => setShowIllustrationModal(false)}
          contentId={loadedContentId}
          content={isEditMode ? editedContent : activeContent.content}
          onChange={refreshIllustrations}
        />
      )}
    </div>
  );
}
