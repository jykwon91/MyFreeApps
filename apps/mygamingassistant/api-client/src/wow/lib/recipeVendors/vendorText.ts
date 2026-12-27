import { formatPrice } from "../../crafting/matPrices";
import { FACTION_NAME } from "../../data/factionNames";
import { placeLabel } from "../../food/recipeSources";
import type { VendorSpot } from "../../types/recipeSources";
import { FACTION, type PlayerFaction } from "../../types/worldMap";
import { RECIPE_VENDOR_TEXT, SET_LOCATION_PROMPT } from "../../data/recipeVendors/recipeVendorText";
import { formatYards } from "../../worldMap/geometry";
import type { VendorGroup } from "../../types/recipeVendors/vendorGroup";

/** "~350 yd away" / "Another continent — boat or zeppelin"; null when your location isn't known. */
export function distanceText(yards: number | null): string | null {
  if (yards === null) return null;
  if (!Number.isFinite(yards)) return RECIPE_VENDOR_TEXT.otherContinent;
  return `${formatYards(yards)} away`;
}

/** "1g 50s"; null when not known. */
export function priceText(price: number | null): string | null {
  return price === null ? null : formatPrice(price);
}

/** "3 recipes · 2 on your route". */
export function offerSummary(group: Pick<VendorGroup, "offers" | "onRoute">): string {
  const count = group.offers.length;
  const recipes = `${count} ${count === 1 ? "recipe" : "recipes"}`;
  return group.onRoute > 0 ? `${recipes} · ${group.onRoute} on your route` : recipes;
}

/** "Neutral, both factions" or the faction's name. */
export function vendorFactionLabel(faction: PlayerFaction | typeof FACTION.neutral): string {
  return faction === FACTION.neutral ? RECIPE_VENDOR_TEXT.neutral : FACTION_NAME[faction];
}

/** "Set your location on the World Map to sort vendors by distance (as the crow flies)." */
export function setLocationText(): string {
  return `${SET_LOCATION_PROMPT.lead} ${SET_LOCATION_PROMPT.link} ${SET_LOCATION_PROMPT.tail}`;
}

/** The faction you can't buy from. */
export function otherFactionName(faction: PlayerFaction): string {
  return FACTION_NAME[faction === FACTION.alliance ? FACTION.horde : FACTION.alliance];
}

/** "— Stormwind City · 53.1, 81.8 · 1g · ~350 yd away": what follows "Buy <recipe> from <vendor>" on a route row. */
export function buyLineDetail(vendor: Pick<VendorSpot, "subzone" | "zoneName" | "x" | "y">, price: number | null, yards: number | null): string {
  const parts = [`${placeLabel(vendor)} · ${vendor.x.toFixed(1)}, ${vendor.y.toFixed(1)}`, priceText(price), distanceText(yards)];
  return `— ${parts.filter(Boolean).join(" · ")}`;
}
