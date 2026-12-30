import { convertPhoto } from '../utils/convert';
import { discardFile } from '../utils/files.web';
import type { Project } from './projectStore';

export type { Project };

/**
 * Projects in the browser: the same as on phones, but in IndexedDB instead of a folder. Two stores: `projects` has
 * what the lists show, with a small picture, and `photos` has the full-size ones. One save is one transaction, so it
 * is there completely or not at all, and the project from before stays when it fails.
 */
const DB = 'whisker-shutter';
const VERSION = 1;

type Size = { width: number; height: number };
type StoredProject = { id: string; name: string; current: Size; original: Size; thumb: Blob; steps: number; updatedAt: number };
type Which = 'current' | 'original';
const photoKey = (id: string, which: Which) => `${id}/${which}`;

const NOT_KEPT = 'This browser doesn’t let the app keep projects here. That can happen in a private window or when site data is blocked. Export the photo to keep it.';
const FULL = 'There is no room left for this project in this browser. Delete projects you don’t need or free up space on this device, or export the photo to keep it.';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('projects', { keyPath: 'id' });
      request.result.createObjectStore('photos');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close the other tabs of Whisker Shutter, and try again.'));
  });
}

const answer = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/**
 * Opens the database for one transaction only: Safari drops connections that stay open while the app is in the
 * background. `work` may only wait for the database itself, or the transaction ends too early.
 */
async function inDb<T>(mode: IDBTransactionMode, work: (projects: IDBObjectStore, photos: IDBObjectStore) => T | Promise<T>): Promise<T> {
  let db: IDBDatabase;
  try {
    db = await openDb();
  } catch (e) {
    throw problem(e, NOT_KEPT);
  }
  try {
    const tx = db.transaction(['projects', 'photos'], mode);
    const finished = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('The browser stopped it.'));
    });
    finished.catch(() => {}); // `work` can fail first
    let result: T;
    try {
      result = await work(tx.objectStore('projects'), tx.objectStore('photos'));
    } catch (e) {
      try {
        tx.abort();
      } catch {
        // it had ended already
      }
      throw e;
    }
    await finished;
    return result;
  } catch (e) {
    throw problem(e, mode === 'readwrite' ? NOT_KEPT : 'This browser could not read the saved projects. Reload the page and try again.');
  } finally {
    db.close();
  }
}

/** What to tell the person. The browser's own words are about databases. */
function problem(e: unknown, otherwise: string): Error {
  if (e instanceof DOMException || e == null) return new Error((e as DOMException | null)?.name === 'QuotaExceededError' ? FULL : otherwise);
  return e instanceof Error ? e : new Error(otherwise);
}

function newId(): string {
  return `p_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`;
}

function defaultName(): string {
  const d = new Date();
  const p = (n: number) => `${n}`.padStart(2, '0');
  return `Project ${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** The pictures of the lists, by project. They change when the project does. */
const thumbs = new Map<string, { updatedAt: number; uri: string }>();
function thumbOf(p: StoredProject): string {
  const had = thumbs.get(p.id);
  if (had?.updatedAt === p.updatedAt) return had.uri;
  if (had) discardFile(had.uri);
  const uri = URL.createObjectURL(p.thumb);
  thumbs.set(p.id, { updatedAt: p.updatedAt, uri });
  return uri;
}

/** The lists don't need the photos themselves, so `current` and `original` only have a uri once a project is opened. */
const toProject = (p: StoredProject, current = '', original = ''): Project => ({
  id: p.id,
  name: p.name,
  current: { uri: current, ...p.current },
  original: { uri: original, ...p.original },
  thumbUri: thumbOf(p),
  steps: p.steps,
  updatedAt: p.updatedAt,
});

/** Newest first. */
export async function listProjects(): Promise<Project[]> {
  const all = await inDb('readonly', (projects) => answer<StoredProject[]>(projects.getAll()));
  for (const [id, { uri }] of thumbs) {
    if (all.some((p) => p.id === id)) continue;
    discardFile(uri);
    thumbs.delete(id);
  }
  return all.sort((a, b) => b.updatedAt - a.updatedAt).map((p) => toProject(p));
}

/** The photos of the project that was opened last. Only one is open at a time. */
let opened: string[] = [];

export async function getProject(id: string): Promise<Project | null> {
  const found = await inDb('readonly', async (projects, photos) => {
    const [project, current, original] = await Promise.all([
      answer<StoredProject | undefined>(projects.get(id)),
      answer<Blob | undefined>(photos.get(photoKey(id, 'current'))),
      answer<Blob | undefined>(photos.get(photoKey(id, 'original'))),
    ]);
    return project && current && original ? { project, current, original } : null;
  });
  if (!found) return null;
  opened.forEach(discardFile);
  const [current, original] = (opened = [found.current, found.original].map((photo) => URL.createObjectURL(photo)));
  return toProject(found.project, current, original);
}

/** The bytes themselves: a photo the person picked is otherwise only a link to a file that can move or change. */
async function copyOf(uri: string): Promise<Blob> {
  const blob = await (await fetch(uri)).blob();
  return new Blob([await blob.arrayBuffer()], { type: blob.type });
}

async function makeThumb(uri: string, otherwise: Blob): Promise<Blob> {
  try {
    const small = await convertPhoto(uri, { format: 'jpeg', quality: 70, width: 480 });
    const blob = await copyOf(small.uri);
    discardFile(small.uri);
    return blob;
  } catch {
    return otherwise;
  }
}

let asked = false;
/** Otherwise the browser may delete projects by itself when the device runs out of space. Firefox asks the person. */
function askToKeep(): void {
  if (asked) return;
  asked = true;
  void (async () => {
    if (!(await navigator.storage?.persisted?.())) await navigator.storage?.persist?.();
  })().catch(() => {});
}

/** Create or update a project from the current session state. */
export const saveProject: typeof import('./projectStore').saveProject = async (input) => {
  const id = input.id ?? newId();
  const current = await copyOf(input.current.uri);
  const original = input.original.uri === input.current.uri ? current : await copyOf(input.original.uri);
  const thumb = await makeThumb(input.current.uri, current);
  const size = ({ width, height }: Size): Size => ({ width, height });

  const saved = await inDb('readwrite', async (projects, photos) => {
    const before = await answer<StoredProject | undefined>(projects.get(id));
    const project: StoredProject = {
      id,
      name: input.name ?? before?.name ?? defaultName(),
      current: size(input.current),
      original: size(input.original),
      thumb,
      steps: input.steps,
      updatedAt: Date.now(),
    };
    photos.put(current, photoKey(id, 'current'));
    photos.put(original, photoKey(id, 'original'));
    projects.put(project);
    return project;
  });
  askToKeep();
  return toProject(saved, input.current.uri, input.original.uri);
};

/** Copy an existing project to a new one ("<name> copy"). */
export async function duplicateProject(id: string): Promise<Project> {
  const copy = await inDb('readwrite', async (projects, photos) => {
    const [project, current, original] = await Promise.all([
      answer<StoredProject | undefined>(projects.get(id)),
      answer<Blob | undefined>(photos.get(photoKey(id, 'current'))),
      answer<Blob | undefined>(photos.get(photoKey(id, 'original'))),
    ]);
    if (!project || !current || !original) throw new Error('Project not found.');
    const made = { ...project, id: newId(), name: `${project.name} copy`, updatedAt: Date.now() };
    photos.put(current, photoKey(made.id, 'current'));
    photos.put(original, photoKey(made.id, 'original'));
    projects.put(made);
    return made;
  });
  return toProject(copy);
}

/** Rename a project. */
export async function renameProject(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  await inDb('readwrite', async (projects) => {
    const project = await answer<StoredProject | undefined>(projects.get(id));
    if (project) projects.put({ ...project, name: trimmed });
  });
}

export async function deleteProject(id: string): Promise<void> {
  await inDb('readwrite', (projects, photos) => {
    projects.delete(id);
    photos.delete(photoKey(id, 'current'));
    photos.delete(photoKey(id, 'original'));
  });
}
