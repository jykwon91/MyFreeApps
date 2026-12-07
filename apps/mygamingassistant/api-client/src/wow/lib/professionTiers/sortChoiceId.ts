import type { ProfessionSort } from "../../types/professionTiers/professionSort";

/** The id of the sort choice for `sort`: "<key>:<direction>", the one format the choices, the website's select and the phone's sheet all use. */
export function sortChoiceId<K extends string>(sort: ProfessionSort<K>): string {
  return `${sort.key}:${sort.direction}`;
}
