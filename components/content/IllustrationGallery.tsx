'use client';

import { useState } from 'react';
import { Illustration } from '@/types';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, Trash2, Star } from 'lucide-react';
import { toast } from 'sonner';
import Image from 'next/image';
import { apiFetch } from '@/lib/api/client';

interface IllustrationGalleryProps {
  illustrations: Illustration[];
  defaultIllustrationId?: string;
  contentId: string;
  onUpdate?: () => void;
}

export function IllustrationGallery({
  illustrations = [],
  defaultIllustrationId,
  contentId,
  onUpdate,
}: IllustrationGalleryProps) {
  const [viewingIllustration, setViewingIllustration] = useState<Illustration | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSettingDefault, setIsSettingDefault] = useState(false);

  const handleDownload = async (illustration: Illustration) => {
    try {
      const response = await fetch(illustration.url);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `illustration_${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Illustration downloaded!');
    } catch (error) {
      console.error('Error downloading illustration:', error);
      toast.error('Failed to download illustration');
    }
  };

  const handleSetAsDefault = async (illustration: Illustration) => {
    if (defaultIllustrationId === illustration.id) {
      toast.info('This illustration is already the default');
      return;
    }

    setIsSettingDefault(true);
    try {
      const response = await apiFetch('/api/set-default-illustration', {
        method: 'POST',
        body: JSON.stringify({
          contentId,
          illustrationId: illustration.id,
        }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to set default illustration');
      }

      toast.success('Default illustration updated');
      onUpdate?.();
      setViewingIllustration(null);
    } catch (error) {
      console.error('Error setting default illustration:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to set default illustration');
    } finally {
      setIsSettingDefault(false);
    }
  };

  const [pendingDelete, setPendingDelete] = useState<Illustration | null>(null);

  const handleDelete = async (illustration: Illustration) => {
    setIsDeleting(true);
    try {
      // Call API route to delete illustration
      const response = await apiFetch('/api/delete-illustration', {
        method: 'POST',
        body: JSON.stringify({
          contentId,
          illustration,
          defaultIllustrationId,
        }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to delete illustration');
      }

      toast.success('Illustration deleted');
      setViewingIllustration(null);
      
      if (onUpdate) {
        onUpdate();
      }
    } catch (error) {
      console.error('Error deleting illustration:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to delete illustration');
    } finally {
      setIsDeleting(false);
    }
  };

  if (illustrations.length === 0) {
    return null;
  }

  return (
    <>
      <div className="space-y-2">
        <h4 className="text-sm font-medium">Illustrations</h4>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {illustrations.map((illustration) => (
            <button
              key={illustration.id}
              onClick={() => setViewingIllustration(illustration)}
              className={`relative flex-shrink-0 w-24 h-24 rounded-lg overflow-hidden border-2 hover:border-primary transition-colors ${
                defaultIllustrationId === illustration.id
                  ? 'border-primary ring-2 ring-primary ring-offset-2'
                  : 'border-border'
              }`}
            >
              <Image
                src={illustration.url}
                alt="Illustration thumbnail"
                fill
                className="object-cover"
                unoptimized
              />
              {defaultIllustrationId === illustration.id && (
                <div className="absolute top-1 right-1 bg-primary rounded-full p-1">
                  <Star className="w-3 h-3 text-primary-foreground fill-current" strokeWidth={1.5} />
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* View Illustration Dialog */}
      {viewingIllustration && (
        <Dialog
          open={!!viewingIllustration}
          onOpenChange={() => setViewingIllustration(null)}
        >
          <DialogContent className="max-w-4xl">
            <DialogHeader>
              <DialogTitle>Illustration</DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              {/* Image */}
              <div className="rounded-lg overflow-hidden border bg-muted/50 relative w-full aspect-video">
                <Image
                  src={viewingIllustration.url}
                  alt="Illustration"
                  fill
                  className="object-contain"
                  unoptimized
                />
              </div>

              {/* Prompt */}
              <div className="p-3 bg-muted/50 rounded-md">
                <p className="text-sm text-muted-foreground">
                  <strong>Prompt:</strong> {viewingIllustration.prompt}
                </p>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t">
                <Button
                  onClick={() => handleSetAsDefault(viewingIllustration)}
                  variant="default"
                  className="gap-2"
                  disabled={isSettingDefault || defaultIllustrationId === viewingIllustration.id}
                >
                  <Star className="w-4 h-4" strokeWidth={1.5} />
                  {defaultIllustrationId === viewingIllustration.id ? 'Default Illustration' : (isSettingDefault ? 'Setting...' : 'Set as Default')}
                </Button>
                <Button
                  onClick={() => handleDownload(viewingIllustration)}
                  variant="outline"
                  className="gap-2"
                >
                  <Download className="w-4 h-4" strokeWidth={1.5} />
                  Download
                </Button>
                <Button
                  onClick={() => setPendingDelete(viewingIllustration)}
                  variant="destructive"
                  className="gap-2"
                  disabled={isDeleting}
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete illustration?"
        description="The image will be permanently removed from storage. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (pendingDelete) await handleDelete(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </>
  );
}
