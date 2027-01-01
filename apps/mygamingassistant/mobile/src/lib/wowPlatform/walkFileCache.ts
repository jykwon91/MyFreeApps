import { reportClientError } from "@platform/mobile";
import { Directory, File, Paths } from "expo-file-system";
import { WALK_CACHE_FOLDER } from "../../constants/wowPlatform";
import type { WalkFileCacheEntry, WalkFileValidators } from "../../types/WalkFileCacheEntry";

interface StoredMeta extends WalkFileValidators {
  /** How long the file is, so a write that was cut off is never taken for the whole file. */
  length: number;
}

function folder(): Directory {
  return new Directory(Paths.cache, WALK_CACHE_FOLDER);
}

function bytesFile(mapId: number): File {
  return new File(folder(), `${mapId}.walk`);
}

function metaFile(mapId: number): File {
  return new File(folder(), `${mapId}.json`);
}

function isMeta(value: unknown): value is StoredMeta {
  if (typeof value !== "object" || value === null) return false;
  const meta = value as Record<string, unknown>;
  return typeof meta.length === "number" && (meta.etag === null || typeof meta.etag === "string") && (meta.lastModified === null || typeof meta.lastModified === "string");
}

/** Forgets a cached walk file (one that turned out damaged), so the next load fetches it. */
export function dropCachedWalkFile(mapId: number): void {
  for (const file of [bytesFile(mapId), metaFile(mapId)]) {
    try {
      if (file.exists) file.delete();
    } catch (error) {
      reportClientError({ description: "Couldn't drop a cached walk file", error, code: "wow_walk_cache_drop_failed" });
    }
  }
}

/** The walk file kept for this continent, or null when there is none or it wasn't written whole. Never throws. */
export async function readCachedWalkFile(mapId: number): Promise<WalkFileCacheEntry | null> {
  try {
    const bytes = bytesFile(mapId);
    const meta = metaFile(mapId);
    if (!bytes.exists || !meta.exists) return null;
    const stored: unknown = JSON.parse(meta.textSync());
    if (!isMeta(stored)) return null;
    const content = await bytes.bytes();
    if (content.length !== stored.length) return null;
    return { bytes: content, validators: { etag: stored.etag, lastModified: stored.lastModified } };
  } catch (error) {
    reportClientError({ description: "Couldn't read a cached walk file", error, code: "wow_walk_cache_read_failed" });
    return null;
  }
}

/**
 * Keeps a walk file (already checked whole) with the marks the website gave it, replacing what was there. The file is
 * written before its marks, so a write cut off leaves no marks and is never read. A cache that can't be written costs only
 * the next fetch: it is reported, not thrown.
 */
export async function writeCachedWalkFile(mapId: number, entry: WalkFileCacheEntry): Promise<void> {
  try {
    folder().create({ idempotent: true, intermediates: true });
    const meta = metaFile(mapId);
    if (meta.exists) meta.delete();
    await bytesFile(mapId).write(entry.bytes);
    const stored: StoredMeta = { ...entry.validators, length: entry.bytes.length };
    await meta.write(JSON.stringify(stored));
  } catch (error) {
    reportClientError({ description: "Couldn't keep a walk file for next time", error, code: "wow_walk_cache_write_failed" });
  }
}
