import AbilityCard from "@/games/wow-forever/components/hunterPets/AbilityCard";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import GuideSection from "@/games/wow-forever/components/shared/GuideSection";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { HUNTER_PETS_EMPTY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import type { PetAbility } from "@mygamingassistant/api-client/wow/types/hunterPets/petAbility";
import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";

interface AbilitiesSectionProps {
  abilities: readonly PetAbility[];
  families: readonly HunterFamily[];
  familyName: string | null;
  teachersBySpell: ReadonlyMap<number, readonly TamableBeast[]>;
}

/** The abilities (of the picked family, if any) with their ranks and teachers. */
export default function AbilitiesSection({ abilities, families, familyName, teachersBySpell }: AbilitiesSectionProps) {
  return (
    <GuideSection
      id="abilities"
      title={familyName ? HUNTER_PETS_COPY.familyAbilitiesTitle(familyName) : HUNTER_PETS_COPY.abilitiesTitle}
      intro={HUNTER_PETS_COPY.abilitiesIntro}
    >
      <p className="text-sm">
        <ProvenanceBadge provenance={PROVENANCE.client} />
      </p>
      {abilities.length === 0 ? (
        <EmptyStateNote message={HUNTER_PETS_EMPTY.noAbilities} />
      ) : (
        <div className="space-y-2">
          {abilities.map((ability) => (
            <AbilityCard
              key={ability.slug}
              ability={ability}
              families={families}
              teachersBySpell={teachersBySpell}
            />
          ))}
        </div>
      )}
    </GuideSection>
  );
}
