import { MACRO_MAX_CHARS } from "./raresConfig";

/** "Where this list comes from": the paragraphs, split where a provenance badge goes. */
export const RARES_NOTE = {
  summary: "Where this list comes from",
  classicBefore: "The list is every rare and rare elite in Classic data",
  classicAfter:
    ", with their levels, where they spawn and what they drop. Forever may have moved a rare, changed its loot or removed it. Only a rare's own items are listed, not random drops.",
  seenBefore: "The game only learns about a creature once a player meets it. Rares our copy of WoW Forever has met are marked",
  /** `confirmedCount` is null while the data loads. */
  seenAfter: (confirmedCount: number | null): string =>
    ` with the day it met them, and use Forever's own name and classification${confirmedCount !== null ? ` — ${confirmedCount} so far` : ""}. Use “Confirmed in Forever” to see only those. More are confirmed each time the game data is refreshed, including rares new in Forever.`,
  respawn: "Rares respawn on a timer and don't always show; any faction can fight them.",
} as const;

/** The `/target` macros for the rares in the list. */
export const RARE_MACROS_COPY = {
  summary: (rareCount: number, macroCount: number): string =>
    `Copy macro — /target the ${rareCount === 1 ? "rare" : `${rareCount} rares`} in this list${macroCount > 1 ? ` (${macroCount} macros)` : ""}`,
  intro: `Make a macro in game (Esc → Macros → New), paste one of these and press it to target any of these rares that's near you. A macro holds at most ${MACRO_MAX_CHARS} characters, so a long list is split.`,
  macroName: (index: number, macroCount: number): string => (macroCount > 1 ? `Macro ${index + 1}` : "Macro"),
  characters: (length: number): string => `${length} / ${MACRO_MAX_CHARS} characters`,
} as const;

/** The seen / killed list. */
export const RARES_LIST_COPY = {
  shown: (shown: number): string => (shown === 1 ? "1 rare" : `${shown} rares`),
  count: (shown: number, seen: number): string => `${RARES_LIST_COPY.shown(shown)} · ${seen} seen / killed`,
  clear: "Clear seen / killed",
  cleared: (count: number): string => `Cleared ${count} seen / killed`,
  resetFilters: "Reset filters",
} as const;
