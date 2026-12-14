import type { DungeonSectionSpec } from "../../types/dungeons/dungeonSectionSpec";

/** Where a split dungeon's bosses go when no source puts them in one part. */
export const UNPLACED_SECTION_NAME = "Not placed in one part";

/**
 * The dungeons players run in parts, by instance map id: each part in run order and the Forever
 * DungeonEncounter ids in it. Within a part the bosses keep the game's own order (`Dungeon.bosses`).
 *
 * The parts are Classic Era's layout; Forever publishes none. Blackrock Spire's and Dire Maul's names are
 * the Forever client's own LFGDungeons rows; the others are the dungeon's doors (`classicDungeons.json`
 * wings) or, for Maraudon, its areas. Every boss's part was read on warcraft.wiki.gg (checked 2026-12-10)
 * and agrees with its cmangos spawn (`classicInteriors.json`). Forever gives each dungeon one level
 * (LBRS and UBRS share a ContentTuning, as do Dire Maul's three), so no part has a level of its own.
 * Blackrock Depths, Gnomeregan and Uldaman aren't split: one instance, any extra door is a back door.
 * A boss left out here shows under `UNPLACED_SECTION_NAME`; `wowDungeonSections.test.ts` keeps every id real.
 */
export const DUNGEON_SECTIONS: Readonly<Record<number, readonly DungeonSectionSpec[]>> = {
  // Blackrock Spire: wiki Lower_Blackrock_Spire, Upper_Blackrock_Spire_(Classic). UBRS bosses stand above z 95.
  // Mor Grayhoof (3761) is summoned in War Master Voone's room, Lower (wiki Mor_Grayhoof; checked 2026-12-14).
  229: [
    { name: "Lower Blackrock Spire", encounters: [267, 268, 269, 270, 271, 272, 274, 273, 275, 3761] },
    { name: "Upper Blackrock Spire", encounters: [3062, 3063, 3068, 3069, 3070] },
  ],
  // Dire Maul: wiki Dire_Maul; Isalien (3759) is summoned in Warpwood Quarter, East (wiki Isalien, checked 2026-12-14); Lord Hel'nurath (2793) is summoned in the Prison of Immol'thar, West (wiki Lord_Hel'nurath).
  429: [
    { name: "Dire Maul - East", encounters: [343, 344, 345, 2792, 346, 3759] },
    { name: "Dire Maul - West", encounters: [350, 347, 348, 349, 361, 2793, 2794] },
    { name: "Dire Maul - North", encounters: [362, 363, 364, 365, 366, 367, 368] },
  ],
  // Scarlet Monastery: four doors, one wing each (wiki Scarlet_Monastery_Graveyard / _Library / _Armory / _Cathedral).
  189: [
    { name: "Graveyard", encounters: [444, 2779] },
    { name: "Library", encounters: [446, 447] },
    { name: "Armory", encounters: [448] },
    { name: "Cathedral", encounters: [449, 450] },
  ],
  // Stratholme: wiki Stratholme_Main_Gate, Stratholme_Service_Entrance. Postmaster Malown (2798) comes from
  // whichever mailbox is opened last, on either side, so he is left unplaced. Jarien and Sothos (3760) stand in the
  // Crimson Throne, Main Gate side (wiki Jarien_and_Sothos, Stratholme_(Classic); checked 2026-12-14).
  329: [
    { name: "Main Gate", encounters: [473, 474, 476, 475, 477, 478, 472, 2796, 2797, 2799, 3760] },
    { name: "Service Entrance", encounters: [479, 480, 481, 482, 483, 484, 2795, 2800] },
  ],
  // Maraudon: wiki Maraudon. Celebras is met first past either side (wiki Celebras_the_Cursed); Tinkerer Gizlock
  // stood in Earth Song Falls until patch 4.0.3a (wiki Tinkerer_Gizlock), as his cmangos spawn does.
  349: [
    { name: "Orange side: Foulspore Cavern", encounters: [422, 423] },
    { name: "Purple side: The Wicked Grotto", encounters: [424] },
    { name: "Inner: Poison Falls and Earth Song Falls", encounters: [425, 426, 427, 428, 429] },
  ],
};
