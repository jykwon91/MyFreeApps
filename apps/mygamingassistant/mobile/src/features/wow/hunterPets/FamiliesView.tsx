import { HUNTER_PETS_COPY } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import type { HunterFamily } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterFamily";
import type { HunterPetsData } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterPetsData";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { petsViewHeading } from "../../../utils/petsViewHeading";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import WowScreenScroll from "../shared/WowScreenScroll";
import FamilyRow from "./FamilyRow";
import HunterPetsAbout from "./HunterPetsAbout";
import PetViewHeading from "./PetViewHeading";

interface FamiliesViewProps {
  data: HunterPetsData;
  picked: HunterFamily | null;
  onPick: (slug: string) => void;
}

/** Every pet family; picking one shows its abilities. */
export default function FamiliesView({ data, picked, onPick }: FamiliesViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <WowScreenScroll testID="pet-families">
      <View style={{ gap: spacing.sm }}>
        <PetViewHeading title={petsViewHeading("families", null)} />
        <ProvenanceBadge provenance={PROVENANCE.client} />
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{HUNTER_PETS_COPY.familiesIntro}</Text>
      </View>
      <View style={{ gap: spacing.sm }}>
        {data.families.map((family) => (
          <FamilyRow
            abilities={data.abilities}
            families={data.families}
            family={family}
            isPicked={family.id === picked?.id}
            key={family.id}
            onPress={() => onPick(family.slug)}
          />
        ))}
      </View>
      <HunterPetsAbout beasts={data.beasts} />
    </WowScreenScroll>
  );
}
