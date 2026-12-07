import type { ProfessionSort } from "../../types/professionTiers/professionSort";
import type { ProfessionSortChoice } from "../../types/professionTiers/professionSortChoice";
import { sortChoiceId } from "./sortChoiceId";

/** The phone's "Sort by" choices: each key in both directions. */
export function buildSortChoices<K extends string>(keys: readonly K[], labels: Readonly<Record<K, string>>): ProfessionSortChoice<K>[] {
  return keys.flatMap((key) =>
    (["asc", "desc"] as const).map((direction) => {
      const sort: ProfessionSort<K> = { key, direction };
      return { id: sortChoiceId(sort), label: `${labels[key]} (${direction === "asc" ? "low to high" : "high to low"})`, sort };
    }),
  );
}
