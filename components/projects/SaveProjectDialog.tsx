'use client';

import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectedVideo, CreateProjectData, UpdateProjectData } from '@/types';
import { useProjects } from '@/hooks/useProjects';
import { useAuth } from '@/lib/context/AuthContext';
import { Loader2, Save } from 'lucide-react';

interface SaveProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
  videos: SelectedVideo[];
  topic: string;
  projectId?: string | null; // If provided, we're updating an existing project
  projectName?: string; // Pre-fill with existing name
  onSaved?: (projectId: string, projectName: string) => void;
}

export function SaveProjectDialog({ 
  isOpen, 
  onClose, 
  videos, 
  topic,
  projectId,
  projectName,
  onSaved 
}: SaveProjectDialogProps) {
  const { user } = useAuth();
  const { createProject, updateProject } = useProjects();
  const [name, setName] = useState(projectName || topic || '');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const isUpdateMode = !!projectId;
  
  // Debug: Log when dialog opens or props change
  useEffect(() => {
    if (isOpen) {
      console.log('=== SaveProjectDialog Opened ===');
      console.log('projectId:', projectId);
      console.log('projectName:', projectName);
      console.log('isUpdateMode:', isUpdateMode);
      console.log('topic:', topic);
      console.log('===============================');
    }
  }, [isOpen, projectId, projectName, isUpdateMode, topic]);
  
  // Update name when projectName prop changes
  useEffect(() => {
    if (projectName) {
      setName(projectName);
    } else if (topic) {
      setName(topic);
    }
  }, [projectName, topic]);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Please enter a project name');
      return;
    }

    if (!user) {
      setError('You must be logged in to save projects');
      return;
    }

    if (videos.length === 0) {
      setError('No videos to save');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const videoIds = videos.map(v => v.id);
      const totalDuration = videos.reduce((sum, v) => {
        // Parse duration string (e.g., "10:30" or "1:20:15")
        const parts = v.duration.split(':').map(Number);
        let seconds = 0;
        if (parts.length === 3) {
          seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
        } else if (parts.length === 2) {
          seconds = parts[0] * 60 + parts[1];
        } else {
          seconds = parts[0];
        }
        return sum + seconds;
      }, 0);

      let resultProjectId: string | null = null;

      if (isUpdateMode && projectId) {
        // Update existing project
        const updateData: UpdateProjectData = {
          name: name.trim(),
          topic,
          videoIds,
          videoCount: videos.length,
          totalDuration,
        };
        
        // Only include description if it has a value
        if (description.trim()) {
          updateData.description = description.trim();
        }
        
        // Only include thumbnail if available
        if (videos[0]?.thumbnail) {
          updateData.thumbnail = videos[0].thumbnail;
        }

        const success = await updateProject(projectId, updateData);

        if (success) {
          resultProjectId = projectId;
        }
      } else {
        // Create new project
        const createData: CreateProjectData = {
          name: name.trim(),
          topic,
          videoIds,
          videoCount: videos.length,
          totalDuration,
          tags: [],
        };
        
        // Only include description if it has a value
        if (description.trim()) {
          createData.description = description.trim();
        }
        
        // Only include thumbnail if available
        if (videos[0]?.thumbnail) {
          createData.thumbnail = videos[0].thumbnail;
        }
        
        resultProjectId = await createProject(createData);
      }

      if (resultProjectId) {
        onSaved?.(resultProjectId, name.trim());
        onClose();
        // Reset form only if creating new (not updating)
        if (!isUpdateMode) {
          setName('');
          setDescription('');
        }
      } else {
        setError(isUpdateMode ? 'Failed to update project' : 'Failed to save project');
      }
    } catch (err) {
      console.error('Error saving project:', err);
      setError('An error occurred while saving');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{isUpdateMode ? 'Update Project' : 'Save Project'}</DialogTitle>
          <DialogDescription>
            {isUpdateMode ? 'Update your project with the current video selection.' : 'Save your video selection to access it later.'} You have selected {videos.length} video{videos.length !== 1 && 's'}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <label htmlFor="project-name" className="text-sm font-medium">
              Project Name *
            </label>
            <Input
              id="project-name"
              placeholder="e.g., React Hooks Tutorial"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSaving}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="project-description" className="text-sm font-medium">
              Description (optional)
            </label>
            <Input
              id="project-description"
              placeholder="Add a description..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSaving}
            />
          </div>

          {error && (
            <div className="text-sm text-red-500 bg-red-50 dark:bg-red-950/20 p-3 rounded-md">
              {error}
            </div>
          )}

          <div className="text-sm text-muted-foreground">
            <p>Topic: <span className="font-medium">{topic}</span></p>
            <p>Videos: <span className="font-medium">{videos.length}</span></p>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={isSaving || !name.trim()}
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {isUpdateMode ? 'Updating...' : 'Saving...'}
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                {isUpdateMode ? 'Update Project' : 'Save Project'}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
