import { jsonFile } from "@/games/wow-forever/lib/jsonFile";
import type { DownrankClassicFile } from "@/games/wow-forever/types/downrank/downrankClassicFile";
import type { DownrankFile } from "@/games/wow-forever/types/downrank/downrankFile";

/**
 * The calculator's generated data (`python -m scripts.wow_downrank.build`), each its own lazy chunk so
 * neither the main bundle nor any other WoW page carries it.
 * `wowJsonFileMaps.test.ts` checks the list matches the files on disk.
 */
export const DOWNRANK_SPELL_FILES: Readonly<Record<string, () => Promise<DownrankFile>>> = {
  "./spells.json": jsonFile(() => import("./spells.json")),
};

export const DOWNRANK_CLASSIC_FILES: Readonly<Record<string, () => Promise<DownrankClassicFile>>> = {
  "./classic/ranks.json": jsonFile(() => import("./classic/ranks.json")),
};
