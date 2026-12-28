import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { EditableImage } from './EditorSession';

/** False in the web version (projectStore.web.ts). */
export const PROJECTS_SUPPORTED: boolean = true;

/**
 * A persisted editing project. Working images live in the document directory
 * (not cache, which the OS can evict). On disk we store paths RELATIVE to the
 * projects root so projects survive a document-container path change (backup /
 * restore, OS migration); absolute uris are reconstructed at read time.
 */
export type Project = {
  id: string;
  name: string;
  current: EditableImage;
  original: EditableImage;
  thumbUri: string;
  steps: number;
  updatedAt: number;
};

type StoredImage = { rel: string; width: number; height: number };
type StoredProject = {
  id: string;
  name: string;
  current: StoredImage;
  original: StoredImage;
  thumbRel: string;
  steps: number;
  updatedAt: number;
};

const ROOT = new Directory(Paths.document, 'projects');
const INDEX = new File(ROOT, 'index.json');
const INDEX_BAK = new File(ROOT, 'index.bak.json');

function ensureRoot() {
  if (!ROOT.exists) ROOT.create({ intermediates: true });
}
function rootUri(): string {
  return ROOT.uri.endsWith('/') ? ROOT.uri : `${ROOT.uri}/`;
}
function absUri(rel: string): string {
  return new File(ROOT, rel).uri;
}
function relOf(uri: string): string {
  const root = rootUri();
  return uri.startsWith(root) ? uri.slice(root.length) : uri;
}
function extOf(uri: string): string {
  return uri.split('?')[0].split('.').pop()?.toLowerCase() || 'jpg';
}
function newId(): string {
  return `p_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`;
}

function toProject(s: StoredProject): Project {
  return {
    id: s.id,
    name: s.name,
    current: { uri: absUri(s.current.rel), width: s.current.width, height: s.current.height },
    original: { uri: absUri(s.original.rel), width: s.original.width, height: s.original.height },
    thumbUri: absUri(s.thumbRel),
    steps: s.steps,
    updatedAt: s.updatedAt,
  };
}

function readStored(): StoredProject[] {
  ensureRoot();
  // Prefer the live index; fall back to the backup if it's missing or corrupt
  // (e.g. a crash mid-write).
  for (const file of [INDEX, INDEX_BAK]) {
    if (!file.exists) continue;
    try {
      const parsed = JSON.parse(file.textSync());
      if (Array.isArray(parsed)) return parsed as StoredProject[];
    } catch {
      // try the backup
    }
  }
  return [];
}

async function writeStored(list: StoredProject[]): Promise<void> {
  ensureRoot();
  const json = JSON.stringify(list);
  // Back up the last-good index via copy (reliable across platforms; `move` is
  // not) so a crash mid-write can be recovered from index.bak.json. Only back up
  // if the current index actually parses — never overwrite a good backup with a
  // truncated/corrupt index.
  try {
    if (INDEX.exists) {
      JSON.parse(INDEX.textSync());
      if (INDEX_BAK.exists) INDEX_BAK.delete();
      await INDEX.copy(INDEX_BAK);
    }
  } catch {
    // index missing or corrupt — keep the existing backup untouched
  }
  if (INDEX.exists) INDEX.delete();
  INDEX.create();
  INDEX.write(json);
}

function saveToken(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/**
 * Copy a (possibly cache) file into the project dir under a fresh versioned name
 * and return its uri. It NEVER overwrites or deletes the currently-committed
 * file; old versions are removed by `cleanupDir` only AFTER the index is updated
 * to point at the new files, so an interrupted save can never lose the project.
 * A file already inside this dir is reused as-is.
 */
async function copyInto(
  dir: Directory,
  name: string,
  srcUri: string,
  token: string,
): Promise<string> {
  const dirUri = dir.uri.endsWith('/') ? dir.uri : `${dir.uri}/`;
  if (srcUri.startsWith(dirUri)) return srcUri; // already persistent in this dir
  const dest = new File(dir, `${name}-${token}.${extOf(srcUri)}`);
  if (dest.exists) dest.delete();
  await new File(srcUri).copy(dest);
  return dest.uri;
}

/** Delete every file in the project dir except the ones we just committed. */
function cleanupDir(dir: Directory, keepUris: string[]) {
  const keep = new Set(keepUris.map((u) => u.split('/').pop()));
  try {
    for (const entry of dir.list()) {
      if (entry instanceof File) {
        const fname = entry.uri.split('/').pop() ?? '';
        if (!keep.has(fname)) {
          try {
            entry.delete();
          } catch {
            // ignore
          }
        }
      }
    }
  } catch {
    // best effort
  }
}

function defaultName(): string {
  const d = new Date();
  const p = (n: number) => `${n}`.padStart(2, '0');
  return `Project ${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Newest first; drops entries whose files have gone missing. */
export async function listProjects(): Promise<Project[]> {
  return readStored()
    .map(toProject)
    .filter((p) => {
      try {
        return new File(p.current.uri).exists;
      } catch {
        return false;
      }
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<Project | null> {
  const s = readStored().find((p) => p.id === id);
  return s ? toProject(s) : null;
}

async function makeThumb(
  dir: Directory,
  srcUri: string,
  token: string,
  fallback: string,
): Promise<string> {
  try {
    const ctx = ImageManipulator.manipulate(srcUri);
    ctx.resize({ width: 480 });
    const rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
    return await copyInto(dir, 'thumb', saved.uri, token);
  } catch {
    return fallback;
  }
}

/** Create or update a project from the current session state. */
export async function saveProject(input: {
  id?: string | null;
  name?: string;
  current: EditableImage;
  original: EditableImage;
  steps: number;
}): Promise<Project> {
  ensureRoot();
  const id = input.id ?? newId();
  const dir = new Directory(ROOT, id);
  if (!dir.exists) dir.create({ intermediates: true });

  const token = saveToken();
  const currentUri = await copyInto(dir, 'current', input.current.uri, token);
  const originalUri = await copyInto(dir, 'original', input.original.uri, token);
  const thumbUri = await makeThumb(dir, input.current.uri, token, currentUri);

  const existing = readStored().find((p) => p.id === id);
  const stored: StoredProject = {
    id,
    name: input.name ?? existing?.name ?? defaultName(),
    current: { rel: relOf(currentUri), width: input.current.width, height: input.current.height },
    original: { rel: relOf(originalUri), width: input.original.width, height: input.original.height },
    thumbRel: relOf(thumbUri),
    steps: input.steps,
    updatedAt: Date.now(),
  };
  const list = readStored().filter((p) => p.id !== id);
  list.push(stored);
  await writeStored(list); // index now points at the new files
  cleanupDir(dir, [currentUri, originalUri, thumbUri]); // remove old versions AFTER commit
  return toProject(stored);
}

/** Copy an existing project to a new one ("<name> copy"). */
export async function duplicateProject(id: string): Promise<Project> {
  const src = readStored().find((p) => p.id === id);
  if (!src) throw new Error('Project not found.');
  ensureRoot();
  const copyId = newId();
  const dir = new Directory(ROOT, copyId);
  if (!dir.exists) dir.create({ intermediates: true });

  const token = saveToken();
  const currentUri = await copyInto(dir, 'current', absUri(src.current.rel), token);
  const originalUri = await copyInto(dir, 'original', absUri(src.original.rel), token);
  let thumbUri = currentUri;
  try {
    thumbUri = await copyInto(dir, 'thumb', absUri(src.thumbRel), token);
  } catch {
    // keep fallback
  }

  const stored: StoredProject = {
    id: copyId,
    name: `${src.name} copy`,
    current: { rel: relOf(currentUri), width: src.current.width, height: src.current.height },
    original: { rel: relOf(originalUri), width: src.original.width, height: src.original.height },
    thumbRel: relOf(thumbUri),
    steps: src.steps,
    updatedAt: Date.now(),
  };
  const list = readStored().filter((p) => p.id !== copyId);
  list.push(stored);
  await writeStored(list);
  cleanupDir(dir, [currentUri, originalUri, thumbUri]);
  return toProject(stored);
}

/** Rename a project. */
export async function renameProject(id: string, name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const list = readStored();
  const idx = list.findIndex((p) => p.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], name: trimmed };
  await writeStored(list);
}

export async function deleteProject(id: string): Promise<void> {
  const dir = new Directory(ROOT, id);
  try {
    if (dir.exists) dir.delete();
  } catch {
    // ignore
  }
  await writeStored(readStored().filter((p) => p.id !== id));
}
