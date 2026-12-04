import type { ASK_FACTION_FILTER } from "../../data/ask/askTools";

/** `search_npcs`'s `faction` argument. */
export type AskFactionFilter = (typeof ASK_FACTION_FILTER)[keyof typeof ASK_FACTION_FILTER];
