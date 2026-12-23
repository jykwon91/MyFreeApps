import type { CraftingFileMap } from "../../hooks/useHelpCraftingFiles";
import type { AuctionPrices } from "../auctionPrices";
import type { ClientItem } from "../clientItem";
import type { EmptyEnchantSlot } from "./emptyEnchantSlot";
import type { GuildHelpMember } from "./guildHelpMember";
import type { GuildHelpPick } from "./guildHelpPick";
import type { GuildHelpSlots } from "./guildHelpSlots";
import type { GuildSlotOptions } from "./guildSlotOptions";
import type { SimMemberNote } from "./sim/simMemberNote";
import type { SimMemberSplit } from "./sim/simMemberSplit";

/** Which of the Help tab's loads failed, and how to read each again. */
export interface GuildHelpFailures {
  /** The guild's gear and recipes. */
  help: boolean;
  /** The recipe files the ranking reads. */
  crafting: boolean;
  /** The item list and the gear sources. */
  items: boolean;
  /** The stored simulation results (PvE only): the quick picks still stand. */
  sim: boolean;
}

/** Everything the Help each other tab shows, for the website and the phone. */
export interface GuildHelpData {
  members: readonly GuildHelpMember[];
  /** The "Made by" member, when one is picked and still in the guild. */
  crafter: GuildHelpMember | null;
  crafters: readonly GuildHelpMember[];
  sim: SimMemberSplit;
  slots: GuildHelpSlots & { notes: SimMemberNote[] };
  totalSlots: number;
  keep: (slot: GuildSlotOptions) => boolean;
  picks: GuildHelpPick[];
  emptySlots: EmptyEnchantSlot[];
  /** How many members the cards are for. */
  helped: number;
  /** The first loads (the guild's gear, recipes, items), not the simulation. */
  isLoadingBase: boolean;
  isSimLoading: boolean;
  failures: GuildHelpFailures;
  /** True while a read after a failure is in flight, by load. */
  retrying: GuildHelpFailures;
  /** Reads again what failed. The two server reads wait out a 429 first (a retry asked for meanwhile is sent when the wait ends); the local file loads go at once. */
  retry: () => void;
  /** The guild's gear and recipes read again, for a retry button of its own. */
  refetchHelp: () => Promise<unknown>;
  isFetchingHelp: boolean;
  refetchSim: () => Promise<unknown>;
  isFetchingSim: boolean;
  /** The stored simulations have loaded (and stay so while a later read fails). */
  isSimLoaded: boolean;
  /** Milliseconds until reads may be sent again after a 429; 0 when they may. */
  msLeft: number;
  prices: AuctionPrices | null;
  craftingFiles: CraftingFileMap | null;
  itemsById: ReadonlyMap<number, ClientItem>;
  /** Re-reads the guild's gear and recipes (and the simulation, in PvE) for a pull to refresh; sends nothing during a 429's wait; resolves when done. */
  refresh: () => Promise<void>;
}
