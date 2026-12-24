import { isGzip } from "@mygamingassistant/api-client/wow/worldMap/walkFile";

/** A walk file's bytes: gzipped by the generator, but a server may already have inflated them. */
export async function inflateWalkFile(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  if (!isGzip(new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength)))) return buffer;
  const body = new Response(buffer).body;
  if (!body) throw new Error("walk graph: empty file");
  return new Response(body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
