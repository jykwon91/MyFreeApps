import { useState } from "react";
import BeastName from "@/games/wow-forever/components/hunterPets/BeastName";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { HUNTER_PETS_EMPTY, TEACHERS_PREVIEW } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import { areTeachersUnknown } from "@mygamingassistant/api-client/wow/lib/hunterPets/areTeachersUnknown";
import type { PetAbilityRank } from "@mygamingassistant/api-client/wow/types/hunterPets/petAbilityRank";
import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";

interface AbilityRankRowProps {
  rank: PetAbilityRank;
  /** The ability is new in Forever, so Classic can't say who teaches it. */
  abilityIsNew: boolean;
  teachers: readonly TamableBeast[];
}

/** One rank: learn level, tooltip, new-in-Forever mark and the beasts that teach it. */
export default function AbilityRankRow({ rank, abilityIsNew, teachers }: AbilityRankRowProps) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? teachers : teachers.slice(0, TEACHERS_PREVIEW);
  const unknown = areTeachersUnknown({ isNew: abilityIsNew }, rank, teachers);
  return (
    <li className="space-y-1 border-t pt-2 first:border-t-0 first:pt-0" data-testid="ability-rank">
      <p className="flex flex-wrap items-center gap-x-2 text-sm">
        <span className="font-medium">{HUNTER_PETS_COPY.rank(rank.rank)}</span>
        <span className="text-muted-foreground">{HUNTER_PETS_COPY.learnedAt(rank.level)}</span>
        {rank.isNew ? <span className="rounded border px-1.5 text-xs">{HUNTER_PETS_COPY.newInForever}</span> : null}
      </p>
      {rank.text ? <p className="text-sm text-muted-foreground">{rank.text}</p> : null}
      {teachers.length > 0 ? (
        <>
          <ul className="space-y-1 text-sm" aria-label={HUNTER_PETS_COPY.teachersOf(rank.rank)}>
            {shown.map((beast) => (
              <li key={beast.id}>
                <BeastName beast={beast} withPlace />
              </li>
            ))}
          </ul>
          {teachers.length > TEACHERS_PREVIEW ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className="min-h-[44px] rounded-md border px-3 text-sm hover:bg-muted/40"
            >
              {showAll ? HUNTER_PETS_COPY.showFewer : HUNTER_PETS_COPY.showAll(teachers.length)}
            </button>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="no-teachers">
          {unknown ? HUNTER_PETS_EMPTY.teachersUnknown : HUNTER_PETS_EMPTY.noTeachers}{" "}
          {unknown ? <ProvenanceBadge provenance={PROVENANCE.unconfirmed} /> : null}
        </p>
      )}
    </li>
  );
}
