import type { GuildHelpPick } from "./guildHelpPick";

/** What the Help each other tab shows after the cost limit. */
export interface GuildHelpSelection {
  picks: GuildHelpPick[];
  /** Slots that were offered to the selection (after the type, member and level filters, before the cost limit). */
  slotCount: number;
  /** Options passed over only because a reagent has no auction price, so the limit can't be checked. */
  hiddenUnknownPrice: number;
}
