import { DUNGEON_SECTIONS, UNPLACED_SECTION_NAME } from "../../data/dungeons/dungeonSections";
import type { Dungeon } from "../../types/dungeons/dungeon";
import type { DungeonSection } from "../../types/dungeons/dungeonSection";
import type { SectionedBoss } from "../../types/dungeons/sectionedBoss";

/**
 * A split dungeon's parts in run order, each with its bosses in the game's order; bosses no part names go
 * last under `UNPLACED_SECTION_NAME`. Empty for a dungeon that isn't split.
 */
export function dungeonSections(dungeon: Pick<Dungeon, "instanceId" | "bosses">): readonly DungeonSection[] {
  const specs = DUNGEON_SECTIONS[dungeon.instanceId];
  if (!specs) return [];
  const sections: DungeonSection[] = specs.map((spec) => ({
    name: spec.name,
    bosses: dungeon.bosses.filter((boss) => spec.encounters.includes(boss.encounter)),
  }));
  const placed = new Set(specs.flatMap((spec) => spec.encounters));
  sections.push({ name: UNPLACED_SECTION_NAME, bosses: dungeon.bosses.filter((boss) => !placed.has(boss.encounter)) });
  return sections.filter((section) => section.bosses.length > 0);
}

/** The bosses in the order the page numbers them, each with its part: part by part for a split dungeon, else the game's own order. */
export function bossesInRunOrder(dungeon: Pick<Dungeon, "instanceId" | "bosses">): readonly SectionedBoss[] {
  const sections = dungeonSections(dungeon);
  if (sections.length === 0) return dungeon.bosses.map((boss) => ({ boss, section: null }));
  return sections.flatMap((section) => section.bosses.map((boss) => ({ boss, section: section.name })));
}
