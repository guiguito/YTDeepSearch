'use client';

import React, { useState, useEffect } from 'react';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

interface PreferencesModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function PreferencesModal({ open, onOpenChange }: PreferencesModalProps) {
  const { preferences, updatePreferences, loading: prefsLoading } = useUserPreferences();
  const [identity, setIdentity] = useState('');
  const [writingStyle, setWritingStyle] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Load current preferences when modal opens
  useEffect(() => {
    if (open && preferences) {
      setIdentity(preferences.identity || '');
      setWritingStyle(preferences.writingStyle || '');
      setSaveSuccess(false);
    }
  }, [open, preferences]);

  const handleSave = async () => {
    setSaving(true);
    setSaveSuccess(false);

    try {
      const success = await updatePreferences({
        identity: identity.trim() || undefined,
        writingStyle: writingStyle.trim() || undefined,
      });

      if (success) {
        setSaveSuccess(true);
        // Close modal after a brief delay to show success
        setTimeout(() => {
          onOpenChange(false);
        }, 800);
      }
    } catch (error) {
      console.error('Error saving preferences:', error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Preferences</DialogTitle>
          <DialogDescription>
            Personalize your content generation experience. This information will be used to tailor the writing style of generated content.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Identity field */}
          <div className="space-y-2">
            <label htmlFor="identity" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
              Who am I?
            </label>
            <Input
              id="identity"
              type="text"
              placeholder="e.g., I'm a software engineer passionate about AI and ML"
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              disabled={saving || prefsLoading}
              maxLength={200}
            />
            <p className="text-xs text-muted-foreground">
              A brief description of yourself (optional, max 200 characters)
            </p>
          </div>

          {/* Writing style field */}
          <div className="space-y-2">
            <label htmlFor="writingStyle" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
              My writing style
            </label>
            <textarea
              id="writingStyle"
              placeholder="e.g., I prefer a conversational yet professional tone with clear examples. Keep paragraphs short and use bullet points where appropriate."
              value={writingStyle}
              onChange={(e) => setWritingStyle(e.target.value)}
              disabled={saving || prefsLoading}
              rows={5}
              maxLength={1000}
              className="flex min-h-[120px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
            <p className="text-xs text-muted-foreground">
              Describe your preferred writing style, tone, and structure (optional, max 1000 characters)
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || prefsLoading}
          >
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" strokeWidth={1.5} />
                Saving...
              </>
            ) : saveSuccess ? (
              'Saved!'
            ) : (
              'Save'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
