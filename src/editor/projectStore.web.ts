import type { Project } from './projectStore';

export type { Project };

/** The web version doesn't keep projects yet, so Studio asks before throwing edits away. */
export const PROJECTS_SUPPORTED = false;

const unsupported = async (): Promise<never> => {
  throw new Error('Saved projects are not available in the web version yet.');
};

export const listProjects = async (): Promise<Project[]> => [];
export const getProject = async (_id: string): Promise<Project | null> => null;
export const saveProject: typeof import('./projectStore').saveProject = unsupported;
export const duplicateProject: typeof import('./projectStore').duplicateProject = unsupported;
export const renameProject: typeof import('./projectStore').renameProject = unsupported;
export const deleteProject: typeof import('./projectStore').deleteProject = unsupported;
