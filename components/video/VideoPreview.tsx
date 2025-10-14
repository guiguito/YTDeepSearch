'use client';

import { useEffect, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { X } from 'lucide-react';

interface VideoPreviewProps {
  videoId: string;
  isVisible: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLDivElement>;
  onMouseEnter?: () => void;
}

export function VideoPreview({ videoId, isVisible, onClose, anchorRef, onMouseEnter }: VideoPreviewProps) {
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [isMouseOver, setIsMouseOver] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isVisible && anchorRef.current) {
      const rect = anchorRef.current.getBoundingClientRect();
      const previewWidth = 480;
      const previewHeight = 270;
      
      // Calculate position - try to show on the right, but adjust if it goes off screen
      let left = rect.right + 10;
      let top = rect.top;

      // Check if preview would go off the right edge of the screen
      if (left + previewWidth > window.innerWidth) {
        // Show on the left instead
        left = rect.left - previewWidth - 10;
      }

      // Check if preview would go off the left edge
      if (left < 10) {
        // Center it horizontally
        left = (window.innerWidth - previewWidth) / 2;
      }

      // Check if preview would go off the bottom
      if (top + previewHeight > window.innerHeight) {
        top = window.innerHeight - previewHeight - 10;
      }

      // Check if preview would go off the top
      if (top < 10) {
        top = 10;
      }

      setPosition({ top, left });
    }
  }, [isVisible, anchorRef]);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) {
        clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  const handleMouseEnter = () => {
    setIsMouseOver(true);
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    if (onMouseEnter) {
      onMouseEnter();
    }
  };

  const handleMouseLeave = () => {
    setIsMouseOver(false);
    // Delay closing to allow moving back to card
    closeTimeoutRef.current = setTimeout(() => {
      onClose();
    }, 300);
  };

  if (!isVisible) return null;

  return (
    <div
      ref={previewRef}
      className="fixed z-[100]"
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <Card className="overflow-hidden shadow-2xl border-2 border-primary/20 animate-in fade-in zoom-in-95 duration-200">
        <div className="relative w-[480px] h-[270px] bg-black">
          <button
            onClick={onClose}
            className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors"
            title="Close preview"
          >
            <X className="w-4 h-4" />
          </button>
          <iframe
            width="480"
            height="270"
            src={`https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&controls=1&modestbranding=1&rel=0&start=0`}
            title="YouTube video preview"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full"
          />
        </div>
      </Card>
    </div>
  );
}
