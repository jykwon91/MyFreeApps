import { teachersBySpell } from "@mygamingassistant/api-client/wow/lib/hunterPets/teachersBySpell";
import type { BeastFilters } from "@mygamingassistant/api-client/wow/types/hunterPets/beastFilters";
import type { HunterPetsData } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterPetsData";
import { useMemo } from "react";
import type { PetsView } from "../../../types/PetsView";
import AbilitiesView from "./AbilitiesView";
import BeastsView from "./BeastsView";
import FamiliesView from "./FamiliesView";

interface HunterPetsContentProps {
  data: HunterPetsData;
  view: PetsView;
  filters: BeastFilters;
  query: string;
  onQueryChange: (query: string) => void;
  change: (patch: Partial<BeastFilters>, view?: PetsView) => void;
}

/** The list that's showing. Each has its own scrolling, so another list starts at its top. */
export default function HunterPetsContent({ data, view, filters, query, onQueryChange, change }: HunterPetsContentProps) {
  const teachers = useMemo(() => teachersBySpell(data.beasts), [data.beasts]);
  // A family the data doesn't have narrows nothing.
  const family = data.families.find((each) => each.slug === filters.family) ?? null;

  if (view === "families") {
    return <FamiliesView data={data} onPick={(slug) => change({ family: slug }, "abilities")} picked={family} />;
  }
  if (view === "abilities") {
    return <AbilitiesView data={data} family={family} onFamilyChange={(slug) => change({ family: slug })} teachers={teachers} />;
  }
  return (
    <BeastsView
      data={data}
      family={family}
      onClear={() => {
        onQueryChange("");
        change({ family: null, query: "" });
      }}
      onFamilyChange={(slug) => change({ family: slug })}
      onQueryChange={onQueryChange}
      onSortChange={(sort) => change({ sort })}
      query={query}
      sort={filters.sort}
    />
  );
}
