import { formatCost } from "../../crafting/matPrices";
import { BLACK_LOTUS_NOTE_MIN_SKILL } from "../../data/gold/herbGoldCopy";
import { levelRange } from "../../food/recipeSources";
import { herbSpotLabel } from "../../gold/herbSpotLabel";
import type { HerbGoldRow } from "../../types/gold/herbGoldRow";

/** "Most near Ziata'jai Ruins, Stranglethorn Vale (40, 60) — 38 spawn points in the zone, zone level 30–40." */
export function herbSpotLine(row: Pick<HerbGoldRow, "spot" | "count" | "levels">): string {
  return `Most near ${herbSpotLabel(row.spot)} — ${row.count} spawn points in the zone${row.levels ? `, zone ${levelRange(row.levels)}` : ""}.`;
}

/** The price figure, and the lines under it; null for a herb nobody is selling. */
export function herbPriceTexts(row: Pick<HerbGoldRow, "copper" | "forSale" | "cheapest">): { each: string; where: string; cheapest: string | null } | null {
  if (row.copper === undefined) return null;
  return {
    each: `${formatCost(row.copper)} each`,
    where: `at the auction house${row.forSale ? `, ${row.forSale} for sale` : ""}`,
    cheapest: row.cheapest === undefined ? null : `Cheapest listing ${formatCost(row.cheapest)}`,
  };
}

/** The skill box's line: what to type, or which herbs open at the skill. */
export function herbSkillStatus(skill: number | null): string {
  return skill === null ? "Type your Herbalism skill to see which herbs you can pick." : `Herbs that open at Herbalism ${skill} or less.`;
}

/** After the source tag: what is left out of the herb list, and why. */
export function herbFootnote(skill: number, level: number | null): string {
  const lotus = skill >= BLACK_LOTUS_NOTE_MIN_SKILL ? "Black Lotus is a rare spawn, not a farm. " : "";
  return `Forever's new herbs and zones aren't known yet, so they aren't listed. ${lotus}The other faction's ground${level === null ? "" : " and zones above your level"} is left out.`;
}
