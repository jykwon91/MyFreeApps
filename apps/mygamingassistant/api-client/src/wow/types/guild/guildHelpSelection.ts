import type { GuildHelpPick } from "./guildHelpPick";

/** What the Help each other tab shows after the cost limit. */
export interface GuildHelpSelection {
  picks: GuildHelpPick[];
  /** Options passed over only because a reagent has no auction price, so the limit can't be checked. */
  hiddenUnknownPrice: number;
}
