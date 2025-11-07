'use client';

import { useState, useEffect, useCallback } from 'react';
import { projectDb } from '@/lib/firebase/firestore';
import { Project, CreateProjectData, UpdateProjectData } from '@/types';
import { useAuth } from '@/lib/context/AuthContext';

export function useProjects() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load all projects
  const loadProjects = useCallback(async () => {
    if (!user?.uid) {
      setProjects([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const allProjects = await projectDb.getAll(user.uid);
      setProjects(allProjects);
    } catch (err) {
      console.error('Error loading projects:', err);
      setError('Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [user?.uid]);

  // Load recent projects
  const loadRecentProjects = useCallback(async (count: number = 5) => {
    if (!user?.uid) {
      setRecentProjects([]);
      return;
    }

    try {
      const recent = await projectDb.getRecent(user.uid, count);
      setRecentProjects(recent);
    } catch (err) {
      console.error('Error loading recent projects:', err);
    }
  }, [user?.uid]);

  // Create a new project
  const createProject = useCallback(async (data: CreateProjectData): Promise<string | null> => {
    if (!user?.uid) {
      setError('You must be logged in to create a project');
      return null;
    }

    try {
      setError(null);
      const projectId = await projectDb.create(user.uid, data);
      await loadProjects(); // Reload projects
      await loadRecentProjects(); // Update recent
      return projectId;
    } catch (err) {
      console.error('Error creating project:', err);
      setError('Failed to create project');
      return null;
    }
  }, [user?.uid, loadProjects, loadRecentProjects]);

  // Get a single project
  const getProject = useCallback(async (projectId: string): Promise<Project | null> => {
    if (!user?.uid) return null;

    try {
      const project = await projectDb.get(user.uid, projectId);
      if (project) {
        // Update last accessed
        await projectDb.updateLastAccessed(user.uid, projectId);
        await loadRecentProjects(); // Update recent list
      }
      return project || null;
    } catch (err) {
      console.error('Error getting project:', err);
      return null;
    }
  }, [user?.uid, loadRecentProjects]);

  // Update a project
  const updateProject = useCallback(async (
    projectId: string,
    data: UpdateProjectData
  ): Promise<boolean> => {
    if (!user?.uid) {
      setError('You must be logged in to update a project');
      return false;
    }

    try {
      setError(null);
      await projectDb.update(user.uid, projectId, data);
      await loadProjects(); // Reload projects
      await loadRecentProjects(); // Update recent
      return true;
    } catch (err) {
      console.error('Error updating project:', err);
      setError('Failed to update project');
      return false;
    }
  }, [user?.uid, loadProjects, loadRecentProjects]);

  // Delete a project
  const deleteProject = useCallback(async (projectId: string): Promise<boolean> => {
    if (!user?.uid) {
      setError('You must be logged in to delete a project');
      return false;
    }

    try {
      setError(null);
      await projectDb.delete(user.uid, projectId);
      await loadProjects(); // Reload projects
      await loadRecentProjects(); // Update recent
      return true;
    } catch (err) {
      console.error('Error deleting project:', err);
      setError('Failed to delete project');
      return false;
    }
  }, [user?.uid, loadProjects, loadRecentProjects]);

  // Search projects
  const searchProjects = useCallback(async (query: string): Promise<Project[]> => {
    if (!user?.uid) return [];

    try {
      return await projectDb.search(user.uid, query);
    } catch (err) {
      console.error('Error searching projects:', err);
      return [];
    }
  }, [user?.uid]);

  // Load projects on mount or when user changes
  useEffect(() => {
    loadProjects();
    loadRecentProjects();
  }, [loadProjects, loadRecentProjects]);

  return {
    projects,
    recentProjects,
    loading,
    error,
    createProject,
    getProject,
    updateProject,
    deleteProject,
    searchProjects,
    refresh: loadProjects,
  };
}
