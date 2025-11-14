'use client';

import { useState } from 'react';
import { ContentType } from '@/lib/ai/contentTypes';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Sparkles, Wand2 } from 'lucide-react';

interface ContentTypeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contentType: ContentType | null;
  onGenerate: (customInstructions?: string) => void;
}

export function ContentTypeDialog({
  open,
  onOpenChange,
  contentType,
  onGenerate,
}: ContentTypeDialogProps) {
  const [customInstructions, setCustomInstructions] = useState('');
  const [useCustom, setUseCustom] = useState(false);

  const handleGenerate = () => {
    onGenerate(useCustom && customInstructions.trim() ? customInstructions.trim() : undefined);
    setCustomInstructions('');
    setUseCustom(false);
    onOpenChange(false);
  };

  const handleLetAIDecide = () => {
    onGenerate(undefined);
    setCustomInstructions('');
    setUseCustom(false);
    onOpenChange(false);
  };

  if (!contentType) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[525px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span>{contentType.icon}</span>
            Generate {contentType.name}
          </DialogTitle>
          <DialogDescription>
            {contentType.description}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Option 1: Let AI Decide */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-primary" strokeWidth={1.5} />
              <Label className="text-sm font-medium">Let AI decide the approach</Label>
            </div>
            <p className="text-xs text-muted-foreground">
              The AI will analyze the videos and create content based on the most important insights.
            </p>
            <Button
              onClick={handleLetAIDecide}
              variant="outline"
              className="w-full"
            >
              <Wand2 className="w-4 h-4 mr-2" strokeWidth={1.5} />
              Generate Automatically
            </Button>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-background px-2 text-muted-foreground">Or</span>
            </div>
          </div>

          {/* Option 2: Custom Instructions */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" strokeWidth={1.5} />
              <Label htmlFor="instructions" className="text-sm font-medium">
                Tell the AI what you want to write about
              </Label>
            </div>
            <p className="text-xs text-muted-foreground">
              Be specific about the angle, focus, or specific aspects you want to cover.
            </p>
            <Textarea
              id="instructions"
              placeholder={`Example: "I want to focus on the practical implementation steps" or "Write about the main differences between version 1 and 2" or "Focus on beginner-friendly explanations"`}
              value={customInstructions}
              onChange={(e) => {
                setCustomInstructions(e.target.value);
                setUseCustom(true);
              }}
              className="min-h-[120px] resize-none"
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              setCustomInstructions('');
              setUseCustom(false);
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={useCustom && !customInstructions.trim()}
          >
            <Sparkles className="w-4 h-4 mr-2" strokeWidth={1.5} />
            Generate Content
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
