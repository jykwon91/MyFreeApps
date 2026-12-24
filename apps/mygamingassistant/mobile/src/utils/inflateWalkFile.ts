import { MAX_WALK_FILE_BYTES, MAX_WALK_GRAPH_BYTES, isGzip, checkWalkFile } from "@mygamingassistant/api-client/wow/worldMap/walkFile";
import { Gunzip } from "fflate";
import { WALK_INFLATE_CHUNK_BYTES } from "../constants/wowPlatform";

function letGo(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * A walk file's bytes, inflated a piece at a time with the thread let go between pieces (Hermes has no
 * DecompressionStream, and one inflate of a continent's file would hold the screen still). A file the website served
 * already inflated passes through. Throws on a file that is too big, damaged, for another continent, or not a whole walk file.
 */
export async function inflateWalkFile(bytes: Uint8Array, mapId: number): Promise<ArrayBuffer> {
  if (bytes.length > MAX_WALK_FILE_BYTES) throw new Error("walk graph: file is too big");
  let inflated: Uint8Array = bytes;
  if (isGzip(bytes)) {
    const pieces: Uint8Array[] = [];
    let total = 0;
    const gunzip = new Gunzip((piece) => {
      total += piece.length;
      pieces.push(piece);
    });
    for (let at = 0; at < bytes.length; at += WALK_INFLATE_CHUNK_BYTES) {
      const end = Math.min(at + WALK_INFLATE_CHUNK_BYTES, bytes.length);
      gunzip.push(bytes.subarray(at, end), end === bytes.length);
      if (total > MAX_WALK_GRAPH_BYTES) throw new Error("walk graph: inflates too big");
      await letGo();
    }
    inflated = new Uint8Array(total);
    let offset = 0;
    for (const piece of pieces) {
      inflated.set(piece, offset);
      offset += piece.length;
    }
  }
  const buffer = inflated.buffer.slice(inflated.byteOffset, inflated.byteOffset + inflated.byteLength) as ArrayBuffer;
  checkWalkFile(buffer, mapId);
  return buffer;
}
