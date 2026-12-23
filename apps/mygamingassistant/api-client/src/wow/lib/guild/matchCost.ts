import { GUILD_HELP_TEXT } from "../../data/guild/guildHelpConfig";
import { formatCost } from "../../crafting/matPrices";
import type { AuctionPrices } from "../../types/auctionPrices";
import type { GuildMatch } from "../../types/guild/guildMatch";
import { matchReagentCost } from "./matchReagentCost";

/** What a card option costs to make: its reagents at auction prices, or nothing to say. */
export type MatchCost = { kind: "free" } | { kind: "copper"; copper: number } | { kind: "unknown" };

/** The cost of an option, or null when nothing is to be said (no prices at all, or a vendor enchant with no turn-ins, which costs its price). */
export function matchCost(match: GuildMatch, prices: AuctionPrices | null | undefined): MatchCost | null {
  const { applier, proposed } = match;
  const copper = applier && proposed.reagents.length === 0 ? null : matchReagentCost(match, prices);
  if (copper === 0) return { kind: "free" };
  if (copper !== null) return { kind: "copper", copper };
  if (prices && proposed.reagents.length > 0) return { kind: "unknown" };
  return null;
}

/** The cost in words. */
export function matchCostText(cost: MatchCost): string {
  if (cost.kind === "free") return GUILD_HELP_TEXT.freeCost;
  if (cost.kind === "copper") return formatCost(cost.copper);
  return GUILD_HELP_TEXT.unknownCost;
}
