import type { ProfessionSort } from "@mygamingassistant/api-client/wow/types/professionTiers/professionSort";
import type { ProfessionSortChoice } from "@mygamingassistant/api-client/wow/types/professionTiers/professionSortChoice";

/** The id of the sort choice that is `sort` (`buildSortChoices` names each "<key>:<direction>"). */
export function sortChoiceId<K extends string>(sort: ProfessionSort<K>): string {
  return `${sort.key}:${sort.direction}`;
}

/** The words for the order in use, e.g. "Total (low to high)". */
export function sortChoiceLabel<K extends string>(choices: readonly ProfessionSortChoice<K>[], sort: ProfessionSort<K>): string {
  return choices.find((choice) => choice.id === sortChoiceId(sort))?.label ?? sort.key;
}
