/**
 * The lines the "Ask" chat's cards put into words, shared by the website's cards and the phone's: what a row says
 * about itself, never how it is laid out.
 */
import { ASK_COPY } from "../../data/ask/askCopy";
import { SLOT_LABELS } from "../../data/itemSlots";
import type { AskDungeonCard } from "../../types/ask/askDungeonCard";
import type { AskNpcRow } from "../../types/ask/askNpcRow";
import type { AskOrigin } from "../../types/ask/askOrigin";
import type { AskPlaceRow } from "../../types/ask/askPlaceRow";
import type { ClientItem } from "../../types/clientItem";
import { levelRange } from "./levelRange";

/** A planned route that is only walking says nothing a distance doesn't. */
const WALK_ONLY = "walk";
const SEPARATOR = " · ";

/** "Goldshire, Elwynn Forest · about 6 min, ~6,100 yd". */
export function npcDetailLine(row: Pick<AskNpcRow, "area" | "distance">): string {
  return `${row.area}${SEPARATOR}${row.distance}`;
}

/** "Route: walk → fly to Auberdine"; null when no route was planned or it is only walking. */
export function npcRouteLine(row: Pick<AskNpcRow, "route">): string | null {
  return row.route && row.route !== WALK_ONLY ? ASK_COPY.routeLine(row.route) : null;
}

/** "<Warlock Trainer>" — an NPC's title in angle brackets, as the game writes it. */
export function npcTitleText(row: Pick<AskNpcRow, "title">): string {
  return `<${row.title}>`;
}

/** "Nearest to Desolace"; null when nothing the results are measured from is known. */
export function npcOriginLine(origin: AskOrigin | null): string | null {
  return origin ? `${ASK_COPY.fromLabel} ${origin.label}` : null;
}

/** "Goldshire, Elwynn Forest · 10–20". */
export function placeDetailLine(row: Pick<AskPlaceRow, "label" | "levels">): string {
  return `${row.label}${row.levels ? `${SEPARATOR}${row.levels}` : ""}`;
}

/** "Head · Requires level 20". */
export function itemDetailLine(item: Pick<ClientItem, "slot" | "requiredLevel">): string {
  return `${SLOT_LABELS[item.slot]}${item.requiredLevel > 0 ? `${SEPARATOR}${ASK_COPY.requiredLevel(item.requiredLevel)}` : ""}`;
}

/** "Level 15–20 · Can enter from level 10 · Westfall". */
export function dungeonSummaryLine(card: Pick<AskDungeonCard, "levelMin" | "levelMax" | "requiredLevel" | "zones">): string {
  return [
    ASK_COPY.levels(levelRange(card.levelMin, card.levelMax)),
    ...(card.requiredLevel !== null ? [ASK_COPY.canEnter(card.requiredLevel)] : []),
    ...(card.zones.length ? [card.zones.join(", ")] : []),
  ].join(SEPARATOR);
}

/** "Near Desolace · Best 5 of 12", or just the count when no place is known. */
export function raresMetaLine(origin: AskOrigin | null, shown: number, total: number): string {
  return `${origin ? `${ASK_COPY.nearLabel} ${origin.label}${SEPARATOR}` : ""}${ASK_COPY.raresFound(shown, total)}`;
}
