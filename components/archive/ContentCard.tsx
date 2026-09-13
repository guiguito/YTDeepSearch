'use client';

import { useMemo, useState } from 'react';
import { GeneratedContent } from '@/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Eye,
  Download,
  Copy,
  Trash2,
  Check,
  Calendar,
  Video,
  Tag,
  Edit,
} from 'lucide-react';
import { formatRelativeTime } from '@/lib/utils/dateUtils';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { exportToMarkdown, exportToPDF, exportToDocx } from '@/lib/utils/exportUtils';
import { resolveContentType } from '@/lib/ai/contentTypes';
import Image from 'next/image';

interface ContentCardProps {
  content: GeneratedContent;
  onDelete: (id: string) => void;
  onView: (content: GeneratedContent) => void;
  onEdit?: (content: GeneratedContent) => void;
}

export function ContentCard({ content, onDelete, onView, onEdit }: ContentCardProps) {
  const [copied, setCopied] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  
  const contentType = resolveContentType(content);
  const contentPreview = content.content.slice(0, 200) + (content.content.length > 200 ? '...' : '');
  const defaultIllustration = useMemo(() => {
    if (!content.illustrations || content.illustrations.length === 0) return undefined;
    if (content.defaultIllustrationId) {
      return (
        content.illustrations.find(ill => ill.id === content.defaultIllustrationId) || content.illustrations[0]
      );
    }
    return content.illustrations[0];
  }, [content.defaultIllustrationId, content.illustrations]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(content.id);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportMarkdown = async () => {
    await exportToMarkdown(content.content, {
      title: content.title,
      sources: content.sources,
      filename: `${content.title}.md`,
    });
  };

  const handleExportPDF = async () => {
    await exportToPDF(content.content, {
      title: content.title,
      sources: content.sources,
      filename: `${content.title}.pdf`,
    });
  };

  const handleExportDocx = async () => {
    await exportToDocx(content.content, {
      title: content.title,
      sources: content.sources,
      filename: `${content.title}.docx`,
    });
  };

  return (
    <Card className="p-6 rounded-lg border hover:shadow-lg hover:-translate-y-1 transition-all">
      {/* Default Illustration */}
      {defaultIllustration && (
        <div className="relative w-full aspect-video mb-4 rounded-lg overflow-hidden border">
          <Image
            src={defaultIllustration.url}
            alt="Default illustration"
            fill
            className="object-cover"
            sizes="(min-width: 1024px) 320px, 100vw"
            priority={false}
          />
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-start gap-3 flex-1">
          <div className="text-3xl">{contentType?.icon || '📄'}</div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold tracking-tight text-lg mb-1 line-clamp-2 break-words">{content.title}</h3>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge variant="secondary" className="text-xs">
                {contentType?.name || content.type}
              </Badge>
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" strokeWidth={1.5} />
                {formatRelativeTime(content.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Topic */}
      {content.topic && (
        <div className="flex items-center gap-2 mb-3 text-sm">
          <Tag className="w-4 h-4 text-muted-foreground" />
          <span className="text-muted-foreground">{content.topic}</span>
        </div>
      )}

      {/* Video Count */}
      {content.videoIds && content.videoIds.length > 0 && (
        <div className="flex items-center gap-2 mb-3 text-sm">
          <Video className="w-4 h-4 text-muted-foreground" />
          <span className="text-muted-foreground">
            Based on {content.videoIds.length} video{content.videoIds.length !== 1 ? 's' : ''}
          </span>
        </div>
      )}

      {/* Content Preview */}
      <div className="mb-4 p-3 bg-muted/50 rounded-md">
        <p className="text-sm text-muted-foreground line-clamp-3">
          {contentPreview}
        </p>
      </div>

      {/* Custom Instructions (if any) */}
      {content.customInstructions && (
        <div className="mb-4 text-xs text-muted-foreground italic">
          Custom instructions: {content.customInstructions.slice(0, 100)}...
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-between gap-2 pt-4 border-t">
        <div className="flex items-center gap-2">
          <Button
            onClick={() => onView(content)}
            variant="default"
            size="sm"
            className="gap-2"
          >
            <Eye className="w-4 h-4" strokeWidth={1.5} />
            View
          </Button>
          
          {onEdit && (
            <Button
              onClick={() => onEdit(content)}
              variant="outline"
              size="sm"
              className="gap-2"
            >
              <Edit className="w-4 h-4" strokeWidth={1.5} />
              Edit
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Copy */}
          <Button
            onClick={handleCopy}
            variant="ghost"
            size="sm"
            className="gap-2"
          >
            {copied ? <Check className="w-4 h-4" strokeWidth={1.5} /> : <Copy className="w-4 h-4" strokeWidth={1.5} />}
          </Button>

          {/* Export Menu */}
          <div className="relative group">
            <Button variant="ghost" size="sm" className="gap-2">
              <Download className="w-4 h-4" strokeWidth={1.5} />
            </Button>
            <div className="absolute right-0 bottom-full mb-2 w-32 bg-white dark:bg-slate-800 rounded-md shadow-lg border hidden group-hover:block z-50">
              <button
                onClick={handleExportMarkdown}
                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm"
              >
                Markdown
              </button>
              <button
                onClick={handleExportPDF}
                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm"
              >
                PDF
              </button>
              <button
                onClick={handleExportDocx}
                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm"
              >
                DOCX
              </button>
            </div>
          </div>

          {/* Delete */}
          <Button
            onClick={() => setConfirmOpen(true)}
            disabled={isDeleting}
            variant="ghost"
            size="sm"
            className="gap-2 text-destructive hover:text-destructive"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete content?"
        description={`"${content.title}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={handleDelete}
      />
    </Card>
  );
}
