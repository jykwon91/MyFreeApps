import type { AuctionChipOption } from "@mygamingassistant/api-client/wow/types/auctionHouse/auctionChipOption";

/** The shared filter chips as the phone's chip rows take them: `value` and `label`. */
export function auctionChipOptions<Id extends string>(chips: readonly AuctionChipOption<Id>[]): { value: Id; label: string }[] {
  return chips.map(({ id, label }) => ({ value: id, label }));
}
