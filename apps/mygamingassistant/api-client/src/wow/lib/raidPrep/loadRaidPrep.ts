import { createSourceLookup, type RawSourcesFile, type SourceLookup } from "../../data/sourceDecode";
import type { RaidPrepData } from "../../types/raidPrep/raidPrepData";

export interface RaidPrepBundle {
  data: RaidPrepData;
  /** Where the consumables nobody crafts come from (Classic). */
  sources: SourceLookup;
}

export async function loadRaidPrep(): Promise<RaidPrepBundle> {
  const [data, sources] = await Promise.all([
    import("../../data/raidPrep/raidPrep.json"),
    import("../../data/raidPrep/classic/sources.json"),
  ]);
  return {
    data: data.default as unknown as RaidPrepData,
    sources: createSourceLookup(sources.default as unknown as RawSourcesFile),
  };
}
