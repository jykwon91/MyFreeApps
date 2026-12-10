/** One part of a dungeon players run on its own (Lower Blackrock Spire, Dire Maul - East), as `data/dungeons/dungeonSections.ts` writes it. */
export interface DungeonSectionSpec {
  name: string;
  /** Its bosses' Forever DungeonEncounter ids, in the order a group meets them. */
  encounters: readonly number[];
}
