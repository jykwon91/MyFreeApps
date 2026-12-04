import { createSourceLookup, type RawSourcesFile } from "../data/sourceDecode";
import { loadZoneById } from "./loadZoneById";
import { resolveNodes } from "./resolveNodes";
import type { GatheringData } from "../types/gathering/gatheringData";
import type { NodeGatheringGuide } from "../types/gathering/nodeGatheringGuide";

/** The spawns (Classic, with Forever's Lock skills), Forever's zone levels, and the guide's crafts file. */
export async function loadGatheringData(guide: NodeGatheringGuide): Promise<GatheringData> {
  const [sources, zoneById, crafts] = await Promise.all([
    import("../data/professions/crafting/classic/sources.json"),
    loadZoneById(),
    guide.crafts?.load() ?? Promise.resolve(null),
  ]);
  const lookup = createSourceLookup(sources.default as unknown as RawSourcesFile);
  return {
    nodes: resolveNodes(guide.nodes, (id) => lookup.reagent(id)),
    zoneById,
    crafts,
  };
}
