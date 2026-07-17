'use client';

import { useEffect, useRef, useState } from 'react';
import { X, Move } from 'lucide-react';

interface VideoPreviewProps {
  videoId: string;
  isVisible: boolean;
  onClose: () => void;
}

export function VideoPreview({ videoId, isVisible, onClose }: VideoPreviewProps) {
  const [position, setPosition] = useState({ top: 100, left: 100 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const previewRef = useRef<HTMLDivElement>(null);

  // Center on screen when first opened
  useEffect(() => {
    if (isVisible) {
      const previewWidth = 480;
      const previewHeight = 270;
      setPosition({
        top: (window.innerHeight - previewHeight) / 2,
        left: (window.innerWidth - previewWidth) / 2,
      });
    }
  }, [isVisible]);

  // Handle dragging
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        setPosition({
          top: e.clientY - dragOffset.y,
          left: e.clientX - dragOffset.x,
        });
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, dragOffset]);

  const handleDragStart = (e: React.MouseEvent) => {
    if (previewRef.current) {
      const rect = previewRef.current.getBoundingClientRect();
      setDragOffset({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
      setIsDragging(true);
    }
  };

  if (!isVisible) return null;

  return (
    <div
      ref={previewRef}
      className="fixed z-[100]"
      style={{
        top: `${position.top}px`,
        left: `${position.left}px`,
        cursor: isDragging ? 'grabbing' : 'default',
      }}
    >
      <div className="overflow-hidden shadow-2xl border border-gray-700 bg-black animate-in fade-in zoom-in-95 duration-200">
        {/* Drag Handle Bar - Minimal */}
        <div 
          className="bg-black text-white px-2 py-1.5 flex items-center justify-between cursor-grab active:cursor-grabbing"
          onMouseDown={handleDragStart}
        >
          <Move className="w-4 h-4 opacity-50 hover:opacity-100 transition-opacity" strokeWidth={1.5} />
          <button
            onClick={onClose}
            className="p-0.5 rounded hover:bg-white/20 transition-colors"
            title="Close preview"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
        
        {/* Video Player */}
        <div className="w-[480px] h-[270px] bg-black">
          <iframe
            width="480"
            height="270"
            src={`https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&controls=1&modestbranding=1&rel=0&start=0`}
            title="YouTube video preview"
            frameBorder="0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            className="w-full h-full block"
          />
        </div>
      </div>
    </div>
  );
}
