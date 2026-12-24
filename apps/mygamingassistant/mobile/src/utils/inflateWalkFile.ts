import { MAX_WALK_FILE_BYTES, MAX_WALK_GRAPH_BYTES, isGzip, checkWalkFile } from "@mygamingassistant/api-client/wow/worldMap/walkFile";
import { yieldToUi } from "@mygamingassistant/api-client/wow/lib/yieldToUi";
import { Gunzip } from "fflate";
import { WALK_INFLATE_CHUNK_BYTES } from "../constants/wowPlatform";
import { concatBytes } from "./concatBytes";

/**
 * A walk file's bytes, inflated a piece at a time with the thread let go between pieces (Hermes has no
 * DecompressionStream, and one inflate of a continent's file would hold the screen still). A file the website served
 * already inflated passes through. Throws on a file that is too big, damaged, for another continent, or not a whole walk file.
 */
export async function inflateWalkFile(bytes: Uint8Array, mapId: number): Promise<ArrayBuffer> {
  if (bytes.length > MAX_WALK_FILE_BYTES) throw new Error("walk graph: file is too big");
  let buffer: ArrayBuffer;
  if (isGzip(bytes)) {
    const pieces: Uint8Array[] = [];
    let total = 0;
    // fflate inflates a whole pushed piece before it hands any of it over, so the cap is checked after that piece: a file can go past
    // it by at most what one piece inflates to (a 16 KiB piece, about 16.5 MiB at gzip's best ratio), and throwing stops the rest.
    const gunzip = new Gunzip((piece) => {
      total += piece.length;
      if (total > MAX_WALK_GRAPH_BYTES) throw new Error("walk graph: inflates too big");
      pieces.push(piece);
    });
    for (let at = 0; at < bytes.length; at += WALK_INFLATE_CHUNK_BYTES) {
      const end = Math.min(at + WALK_INFLATE_CHUNK_BYTES, bytes.length);
      gunzip.push(bytes.subarray(at, end), end === bytes.length);
      await yieldToUi();
    }
    buffer = concatBytes(pieces, total).buffer as ArrayBuffer;
  } else {
    buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  }
  checkWalkFile(buffer, mapId);
  return buffer;
}
