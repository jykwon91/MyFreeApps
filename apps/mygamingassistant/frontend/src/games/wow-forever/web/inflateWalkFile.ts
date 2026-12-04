const GZIP_MAGIC = [0x1f, 0x8b];

/** A walk file's bytes: gzipped by the generator, but a server may already have inflated them. */
export async function inflateWalkFile(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (head[0] !== GZIP_MAGIC[0] || head[1] !== GZIP_MAGIC[1]) return buffer;
  const body = new Response(buffer).body;
  if (!body) throw new Error("walk graph: empty file");
  return new Response(body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
