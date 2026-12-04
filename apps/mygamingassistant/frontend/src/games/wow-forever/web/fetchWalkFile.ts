import { inflateWalkFile } from "@/games/wow-forever/web/inflateWalkFile";

/** A continent's walk graph, from the website's own `public/wow-walk/`. */
export async function fetchWalkFile(mapId: number): Promise<ArrayBuffer> {
  const res = await fetch(`/wow-walk/${mapId}.walk`);
  if (!res.ok) throw new Error(`walk graph ${mapId}: HTTP ${res.status}`);
  return inflateWalkFile(await res.arrayBuffer());
}
