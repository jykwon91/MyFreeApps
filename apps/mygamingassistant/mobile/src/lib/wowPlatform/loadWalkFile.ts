import { MAX_WALK_FILE_BYTES } from "@mygamingassistant/api-client/wow/worldMap/walkFile";
import { reportClientError } from "@platform/mobile";
import { WalkFileVersionError } from "@mygamingassistant/api-client/wow/worldMap/WalkFileVersionError";
import { WEB_BASE_URL } from "../../constants/api";
import { WALK_FETCH_TIMEOUT_MS, WALK_FILE_PATH } from "../../constants/wowPlatform";
import type { WalkFileValidators } from "../../types/WalkFileCacheEntry";
import { concatBytes } from "../../utils/concatBytes";
import { inflateWalkFile } from "../../utils/inflateWalkFile";
import { dropCachedWalkFile, readCachedWalkFile, writeCachedWalkFile } from "./walkFileCache";
import { WalkNetworkError } from "./WalkNetworkError";

const HTTP_NOT_MODIFIED = 304;
const HTTP_SERVER_ERROR = 500;

/** The continents whose cached file was already checked against the website this run, so it is asked about once. */
const revalidated = new Set<number>();

/** The checks with the website now under way, so a test can wait for them. */
const refreshing = new Set<Promise<void>>();

/** Forgets what was checked this run (for tests). */
export function resetWalkFileRevalidation(): void {
  revalidated.clear();
}

/** Resolves once every check of a kept file against the website that is under way has finished. */
export async function settleWalkFileRefreshes(): Promise<void> {
  await Promise.all([...refreshing]);
}

interface Fetched {
  bytes: Uint8Array;
  validators: WalkFileValidators;
}

function tooBig(mapId: number): Error {
  return new Error(`walk graph ${mapId}: file is too big`);
}

/**
 * The body, read a piece at a time where the platform allows so a body of unknown length stops at the cap, not after it. React
 * Native's own `fetch` has no `response.body` stream, so on a phone this reads the whole body with `arrayBuffer()` and the
 * Content-Length check before it is the guard that stops a file announced too big; the size is checked again once it is read.
 */
async function readCapped(response: Response, mapId: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_WALK_FILE_BYTES) throw tooBig(mapId);
    return new Uint8Array(buffer);
  }
  const pieces: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_WALK_FILE_BYTES) {
      await reader.cancel();
      throw tooBig(mapId);
    }
    pieces.push(value);
  }
  return concatBytes(pieces, total);
}

async function fetchWalkBytes(mapId: number, known: WalkFileValidators | null): Promise<Fetched | "unchanged"> {
  const headers: Record<string, string> = {};
  if (known?.etag) headers["If-None-Match"] = known.etag;
  else if (known?.lastModified) headers["If-Modified-Since"] = known.lastModified;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WALK_FETCH_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await fetch(`${WEB_BASE_URL}${WALK_FILE_PATH}/${mapId}.walk`, { headers, signal: controller.signal });
    } catch (error) {
      throw new WalkNetworkError(error);
    }
    if (response.status === HTTP_NOT_MODIFIED && known) return "unchanged";
    // The website failing on its own side is an outage, as is not answering; a 4xx is a file that isn't where it should be.
    if (response.status >= HTTP_SERVER_ERROR) throw new WalkNetworkError(new Error(`HTTP ${response.status}`));
    if (!response.ok) throw new Error(`walk graph ${mapId}: HTTP ${response.status}`);
    const announced = Number(response.headers.get("Content-Length"));
    if (announced > MAX_WALK_FILE_BYTES) {
      await response.body?.cancel();
      throw tooBig(mapId);
    }
    let bytes: Uint8Array;
    try {
      bytes = await readCapped(response, mapId);
    } catch (error) {
      // The timeout cut the body off: the website was too slow, which is the network's trouble, not the file's.
      throw controller.signal.aborted ? new WalkNetworkError(error) : error;
    }
    return { bytes, validators: { etag: response.headers.get("ETag"), lastModified: response.headers.get("Last-Modified") } };
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches the website's file, checks it whole, and keeps it for next time: the bytes are inflated, or this throws. */
async function fetchAndKeep(mapId: number): Promise<ArrayBuffer> {
  const fetched = await fetchWalkBytes(mapId, null);
  if (fetched === "unchanged") throw new Error(`walk graph ${mapId}: nothing came back`);
  const graph = await inflateWalkFile(fetched.bytes, mapId);
  await writeCachedWalkFile(mapId, fetched);
  return graph;
}

/** With a file kept, asks the website once per run whether it has a newer one, and keeps that; offline or failing, the kept one stays. */
async function refreshKept(mapId: number, validators: WalkFileValidators): Promise<void> {
  if (revalidated.has(mapId)) return;
  revalidated.add(mapId);
  try {
    const fetched = await fetchWalkBytes(mapId, validators);
    if (fetched === "unchanged") return;
    await inflateWalkFile(fetched.bytes, mapId);
    await writeCachedWalkFile(mapId, fetched);
  } catch (error) {
    // The kept file is still good, and the website not answering is no reason to say anything. A file it did answer with that
    // can't be used (damaged, another layout, an HTTP error) is something to know about.
    // A layout this app can't read is told to the player when a trip needs it, and not by a report from everyone on an older app.
    if (error instanceof WalkNetworkError || error instanceof WalkFileVersionError) return;
    reportClientError({ description: "The website's newer walk file couldn't be used, so the kept one stays", error, code: "wow_walk_refresh_failed" });
  }
}

/**
 * A continent's walk file from the website (`/wow-walk/<id>.walk`, the same address the website itself loads it from), inflated and
 * checked whole. Fetched the first time and kept on the phone; after that it's read from there, with no wait and no network, and
 * the website is asked once per run whether it has a newer one. A kept file that turns out damaged is dropped and fetched once; if
 * that one is damaged too the load fails, so a bad file can never loop.
 */
export async function loadWalkFile(mapId: number): Promise<ArrayBuffer> {
  const kept = await readCachedWalkFile(mapId);
  if (kept) {
    try {
      const graph = await inflateWalkFile(kept.bytes, mapId);
      const refresh = refreshKept(mapId, kept.validators);
      refreshing.add(refresh);
      void refresh.finally(() => refreshing.delete(refresh));
      return graph;
    } catch (error) {
      reportClientError({ description: "A kept walk file was damaged, so it was fetched again", error, code: "wow_walk_cache_damaged" });
      dropCachedWalkFile(mapId);
    }
  }
  return fetchAndKeep(mapId);
}
