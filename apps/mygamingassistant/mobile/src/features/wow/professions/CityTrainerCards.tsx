import type { TrainerNpc } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import TrainerLine from "../shared/TrainerLine";

interface CityTrainerCardsProps {
  cities: readonly { city: string; npc: TrainerNpc }[];
  towns: readonly TrainerNpc[];
}

/** Where to train, for the chosen faction: a trainer in each capital, then the town trainers, tagged as Classic data. */
export default function CityTrainerCards({ cities, towns }: CityTrainerCardsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID={PROFESSIONS_TEST_IDS.trainers}>
      {cities.map(({ city, npc }) => (
        <View key={city} style={{ padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }}>
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{city}</Text>
          <TrainerLine npc={npc} />
        </View>
      ))}
      <View>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{PROFESSIONS_MESSAGES.alsoInTowns}</Text>
        {towns.map((npc) => (
          <TrainerLine key={npc.npcId} npc={npc} />
        ))}
      </View>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {PROFESSIONS_MESSAGES.trainersFrom} <ProvenanceBadge {...CLASSIC_ROUTE_TAG} />
      </Text>
    </View>
  );
}
