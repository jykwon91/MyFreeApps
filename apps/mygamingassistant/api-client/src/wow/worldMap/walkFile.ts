import { WalkFileVersionError } from "./WalkFileVersionError";
import { WALK_FILE_VERSION } from "./walkGraph";

/**
 * A walk file's bytes, before and after inflating: what any app that downloads `public/wow-walk/<mapId>.walk`
 * checks before it trusts them (the layout is in `walkGraph.ts`).
 */

/** The two bytes a gzip stream starts with. */
export const GZIP_MAGIC: readonly [number, number] = [0x1f, 0x8b];

/** The most a downloaded walk file may be (the largest, a continent's, is under 2 MB), so a wrong answer can't fill the device. */
export const MAX_WALK_FILE_BYTES = 8 * 1024 * 1024;

/** The most a walk file may inflate to (the largest continent is about 8 MB). */
export const MAX_WALK_GRAPH_BYTES = 32 * 1024 * 1024;

const HEADER_BYTES = 24;

/** Whether the bytes are gzipped (a server may already have inflated a file it served). */
export function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === GZIP_MAGIC[0] && bytes[1] === GZIP_MAGIC[1];
}

/** How long the inflated file must be, from its own header (`export.py`'s layout: 24 + 9n + 13m + 4h + 4h² + the labels' JSON). */
export function walkFileLength(header: DataView): number {
  const n = header.getUint32(8, true);
  const m = header.getUint32(12, true);
  const h = header.getUint32(16, true);
  const json = header.getUint32(20, true);
  return HEADER_BYTES + 9 * n + 13 * m + 4 * h + 4 * h * h + json;
}

/** Throws unless these inflated bytes are a whole walk file (of continent `mapId`, when that is given): its tag, then exactly the length its header counts. */
export function checkWalkFile(buffer: ArrayBuffer, mapId?: number): void {
  if (buffer.byteLength < HEADER_BYTES) throw new Error("walk graph: file too short");
  const bytes = new Uint8Array(buffer, 0, 4);
  if (String.fromCharCode(...bytes) !== "MGWK") throw new Error("walk graph: not a walk file");
  const header = new DataView(buffer);
  if (header.getUint16(4, true) !== WALK_FILE_VERSION) throw new WalkFileVersionError();
  if (mapId !== undefined && header.getUint16(6, true) !== mapId) throw new Error("walk graph: file is for another map");
  if (walkFileLength(header) !== buffer.byteLength) throw new Error("walk graph: file is cut short or damaged");
}
