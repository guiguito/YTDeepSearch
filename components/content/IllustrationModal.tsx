'use client';

import { useState, useEffect, useCallback } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Sparkles, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Illustration } from '@/types';
import Image from 'next/image';

interface IllustrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  contentId: string;
  userId: string;
  content: string;
  onChange?: () => void;
}

export function IllustrationModal({
  isOpen,
  onClose,
  contentId,
  userId,
  content,
  onChange,
}: IllustrationModalProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentIllustration, setCurrentIllustration] = useState<Illustration | null>(null);
  const [editedPrompt, setEditedPrompt] = useState('');
  const [hasGenerated, setHasGenerated] = useState(false);

  const generateIllustration = useCallback(async (prompt?: string, setAsDefault: boolean = false) => {
    setIsGenerating(true);
    try {
      const response = await fetch('/api/generate-illustration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contentId,
          userId,
          content: prompt ? undefined : content,
          prompt,
          setAsDefault,
        }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to generate illustration');
      }

      const illustration = result.data.illustration;
      setCurrentIllustration(illustration);
      setEditedPrompt(illustration.prompt);
      
      onChange?.();

      if (setAsDefault) {
        toast.success('Illustration saved as default!');
      } else {
        toast.success('Illustration generated!');
      }
    } catch (error) {
      console.error('Error generating illustration:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to generate illustration');
    } finally {
      setIsGenerating(false);
    }
  }, [contentId, userId, content, onChange]);

  const handleGenerateNew = () => {
    generateIllustration(editedPrompt);
  };

  const handleSaveAsDefault = async () => {
    if (!currentIllustration) return;

    try {
      const response = await fetch('/api/set-default-illustration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contentId,
          userId,
          illustrationId: currentIllustration.id,
        }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to set default illustration');
      }

      toast.success('Illustration saved as default!');
      onChange?.();
      handleClose();
    } catch (error) {
      console.error('Error setting default illustration:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to set default illustration');
    }
  };

  const handleClose = () => {
    setCurrentIllustration(null);
    setEditedPrompt('');
    setHasGenerated(false);
    onClose();
  };

  // Auto-generate on open
  useEffect(() => {
    if (isOpen && !hasGenerated && !isGenerating && !currentIllustration) {
      setHasGenerated(true);
      generateIllustration();
    }
  }, [isOpen, hasGenerated, isGenerating, currentIllustration, generateIllustration]);

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-yellow-500" strokeWidth={1.5} />
            Create Illustration
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Loading State */}
          {isGenerating && (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <Loader2 className="w-12 h-12 animate-spin text-primary" strokeWidth={1.5} />
              <p className="text-muted-foreground">
                {currentIllustration 
                  ? 'Generating new illustration...' 
                  : 'Creating your illustration...'}
              </p>
            </div>
          )}

          {/* Generated Illustration */}
          {currentIllustration && !isGenerating && (
            <div className="space-y-4">
              {/* Image Display */}
              <div className="rounded-lg overflow-hidden border bg-muted/50 relative w-full aspect-video">
                <Image
                  src={currentIllustration.url}
                  alt="Generated illustration"
                  fill
                  className="object-contain"
                  unoptimized
                />
              </div>

              {/* Prompt Editor */}
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Edit prompt to regenerate:
                </label>
                <Textarea
                  value={editedPrompt}
                  onChange={(e) => setEditedPrompt(e.target.value)}
                  placeholder="Describe the illustration you want..."
                  rows={4}
                  className="resize-none"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t">
                <Button
                  onClick={handleGenerateNew}
                  variant="outline"
                  className="gap-2"
                  disabled={isGenerating || !editedPrompt.trim()}
                >
                  <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                  Generate New Illustration
                </Button>
                <Button
                  onClick={handleSaveAsDefault}
                  variant="default"
                  className="gap-2"
                  disabled={isGenerating}
                >
                  <Star className="w-4 h-4" strokeWidth={1.5} />
                  Save as Default Illustration
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
