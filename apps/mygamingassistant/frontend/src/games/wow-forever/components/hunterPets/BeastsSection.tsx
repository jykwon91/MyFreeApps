import { useState } from "react";
import BeastFiltersBar from "@/games/wow-forever/components/hunterPets/BeastFiltersBar";
import BeastRow from "@/games/wow-forever/components/hunterPets/BeastRow";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import GuideSection from "@/games/wow-forever/components/shared/GuideSection";
import { BEASTS_PAGE_SIZE, HUNTER_PETS_EMPTY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { filterBeasts } from "@mygamingassistant/api-client/wow/lib/hunterPets/filterBeasts";
import type { BeastFilters } from "@mygamingassistant/api-client/wow/types/hunterPets/beastFilters";
import type { HunterPetsData } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterPetsData";
import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";

interface BeastsSectionProps {
  data: HunterPetsData;
  filters: BeastFilters;
  onChange: (patch: Partial<BeastFilters>) => void;
}

/** The tamable beasts: search, family and sort, shown a page at a time. */
export default function BeastsSection({ data, filters, onChange }: BeastsSectionProps) {
  const [pages, setPages] = useState(1);
  const matches = filterBeasts(data.beasts, data.families, filters);
  const shown = matches.slice(0, pages * BEASTS_PAGE_SIZE);
  const familyName = new Map(data.families.map((f) => [f.id, f.name]));
  return (
    <GuideSection
      id="beasts"
      title={HUNTER_PETS_COPY.beastsTitle}
      intro={HUNTER_PETS_COPY.beastsIntro}
    >
      <BeastFiltersBar
        families={data.families}
        filters={filters}
        onChange={(patch) => {
          setPages(1);
          onChange(patch);
        }}
      />
      <p className="text-sm text-muted-foreground" aria-live="polite" data-testid="beast-count">
        {HUNTER_PETS_COPY.beastCount(matches.length, data.beasts.length)}
      </p>
      {matches.length === 0 ? (
        <EmptyStateNote message={HUNTER_PETS_EMPTY.noBeasts} />
      ) : (
        <ul className="space-y-2" aria-label={HUNTER_PETS_COPY.beastsTitle}>
          {shown.map((beast) => (
            <BeastRow
              key={beast.id}
              beast={beast}
              familyName={familyName.get(beast.familyId) ?? ""}
            />
          ))}
        </ul>
      )}
      {shown.length < matches.length ? (
        <button
          type="button"
          onClick={() => setPages((n) => n + 1)}
          className="min-h-[44px] w-full rounded-md border px-3 text-sm hover:bg-muted/40"
          data-testid="beasts-show-more"
        >
          {HUNTER_PETS_COPY.showMore(matches.length - shown.length)}
        </button>
      ) : null}
    </GuideSection>
  );
}
