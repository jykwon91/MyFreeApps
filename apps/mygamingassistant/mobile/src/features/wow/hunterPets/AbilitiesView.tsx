import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { HUNTER_PETS_EMPTY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsConfig";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import type { HunterPetsData } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterPetsData";
import type { TamableBeast } from "@mygamingassistant/api-client/wow/types/hunterPets/tamableBeast";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { petsViewHeading } from "../../../utils/petsViewHeading";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import WowScreenScroll from "../shared/WowScreenScroll";
import AbilityItem from "./AbilityItem";
import FamilyField from "./FamilyField";
import HunterPetsAbout from "./HunterPetsAbout";
import PetViewHeading from "./PetViewHeading";

interface AbilitiesViewProps {
  data: HunterPetsData;
  family: HunterFamily | null;
  onFamilyChange: (slug: string | null) => void;
  teachers: ReadonlyMap<number, readonly TamableBeast[]>;
}

/** The pet abilities, or one family's, each folded until opened. */
export default function AbilitiesView({ data, family, onFamilyChange, teachers }: AbilitiesViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const abilities = family ? data.abilities.filter((ability) => ability.familyIds.includes(family.id)) : data.abilities;
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <WowScreenScroll testID="pet-abilities">
      <FamilyField families={data.families} family={family} onChange={onFamilyChange} />
      <View style={{ gap: spacing.sm }}>
        <PetViewHeading title={petsViewHeading("abilities", family?.name ?? null)} />
        <ProvenanceBadge provenance={PROVENANCE.client} />
        <Text style={note}>{HUNTER_PETS_COPY.abilitiesIntro}</Text>
      </View>
      {abilities.length === 0 ? (
        <Text style={note}>{HUNTER_PETS_EMPTY.noAbilities}</Text>
      ) : (
        <View>
          {abilities.map((ability) => (
            <AbilityItem ability={ability} families={data.families} key={ability.slug} teachers={teachers} />
          ))}
        </View>
      )}
      <HunterPetsAbout beasts={data.beasts} />
    </WowScreenScroll>
  );
}
