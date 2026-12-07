import type { ChangeIndex } from "../../types/changes/changeIndex";

/** The words the Changes vs Classic page says that the website and the phone share. */
export const CHANGES_COPY = {
  title: "Changes vs Classic",
  subtitle: "Talents, class spells, items, quests and zones that WoW Forever changed or added, old and new side by side.",
  noteTitle: "How this list is made",
  categoryLegend: "Category",
  classLegend: "Class",
  everyClass: "Every class",
  searchLabel: "Search",
  searchPlaceholder: "Name, or a word from the change",
  rowWhat: "What",
  rowClassic: "Classic",
  rowForever: "Forever",
  /** One side of a row that the game doesn't have. */
  notThere: "—",
  notThereSpoken: "not there",
  empty: "No changes match these filters.",
  loadError: (category: string) => `Couldn't load the ${category.toLowerCase()} changes.`,
  sinceLabel: (build: string) => `Only what changed since build ${build}`,
  sinceNote: "\"Only what changed since the last build\" appears after the next game-data refresh — this is the first build compared.",
} as const;

/** The note's opening paragraph and its four points, from the index. Numbers are left out when there are none. */
export function changesNote({ build, classicBuild, gaps, questsSeenOn }: ChangeIndex): { intro: string; points: string[] } {
  return {
    intro: `Every row is worked out by comparing the WoW Forever game files (build ${build}) with the Classic Era game files (build ${classicBuild}). Nothing here is written by hand. Talent and spell numbers on the Classic side are filled from Classic 1.12 data.`,
    points: [
      `Items: only name, quality, item level, required level, armor, weapon damage and speed, and the main stats are compared. Effects like hit or spell power aren't.${
        gaps.itemsUnlisted > 0 ? ` ${gaps.itemsUnlisted.toLocaleString()} other new items (quest items, trade goods and the like) aren't listed.` : ""
      }`,
      `Class spells: trainer spells only.${
        gaps.spellsIncomplete > 0
          ? ` ${gaps.spellsIncomplete.toLocaleString()} spell ranks have a value the game files don't fill in, so they can't be compared.`
          : ""
      }`,
      `Quests: only new quests named by the game client, seen on ${questsSeenOn}.${
        gaps.questsUnnamed > 0 ? ` ${gaps.questsUnnamed.toLocaleString()} more new quests have no name yet and aren't listed.` : ""
      }`,
      "Server-side changes (drops, vendors, spawns) aren't in the game files, so they aren't here.",
    ],
  };
}
