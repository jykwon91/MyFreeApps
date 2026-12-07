import { sortChoiceId } from "@mygamingassistant/api-client/wow/lib/professionTiers/sortChoiceId";
import type { ProfessionSort } from "@mygamingassistant/api-client/wow/types/professionTiers/professionSort";
import type { ProfessionSortChoice } from "@mygamingassistant/api-client/wow/types/professionTiers/professionSortChoice";

/** The words for the order in use, e.g. "Total (low to high)". */
export function sortChoiceLabel<K extends string>(choices: readonly ProfessionSortChoice<K>[], sort: ProfessionSort<K>): string {
  return choices.find((choice) => choice.id === sortChoiceId(sort))?.label ?? sort.key;
}
