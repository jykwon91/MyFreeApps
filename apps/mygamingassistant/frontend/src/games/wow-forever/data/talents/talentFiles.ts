import { jsonFile } from "@/games/wow-forever/lib/jsonFile";
import type { ClassicTalentFile } from "@/games/wow-forever/types/talents/classicTalentFile";
import type { TalentFile } from "@/games/wow-forever/types/talents/talentFile";

/**
 * Each class's talent data, its own lazy chunk: the calculator loads one
 * class's Forever file and its Classic comparison, never all nine.
 * `wowJsonFileMaps.test.ts` checks the list matches the files on disk.
 */
export const FOREVER_TALENT_FILES: Readonly<Record<string, () => Promise<TalentFile>>> = {
  "./druid.json": jsonFile(() => import("./druid.json")),
  "./hunter.json": jsonFile(() => import("./hunter.json")),
  "./mage.json": jsonFile(() => import("./mage.json")),
  "./paladin.json": jsonFile(() => import("./paladin.json")),
  "./priest.json": jsonFile(() => import("./priest.json")),
  "./rogue.json": jsonFile(() => import("./rogue.json")),
  "./shaman.json": jsonFile(() => import("./shaman.json")),
  "./warlock.json": jsonFile(() => import("./warlock.json")),
  "./warrior.json": jsonFile(() => import("./warrior.json")),
};

export const CLASSIC_TALENT_FILES: Readonly<Record<string, () => Promise<ClassicTalentFile>>> = {
  "./classic/druid.json": jsonFile(() => import("./classic/druid.json")),
  "./classic/hunter.json": jsonFile(() => import("./classic/hunter.json")),
  "./classic/mage.json": jsonFile(() => import("./classic/mage.json")),
  "./classic/paladin.json": jsonFile(() => import("./classic/paladin.json")),
  "./classic/priest.json": jsonFile(() => import("./classic/priest.json")),
  "./classic/rogue.json": jsonFile(() => import("./classic/rogue.json")),
  "./classic/shaman.json": jsonFile(() => import("./classic/shaman.json")),
  "./classic/warlock.json": jsonFile(() => import("./classic/warlock.json")),
  "./classic/warrior.json": jsonFile(() => import("./classic/warrior.json")),
};
