import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import type { FoodReagent } from "@mygamingassistant/api-client/wow/types/food";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { View } from "react-native";
import { FOOD_MESSAGES, FOOD_TEST_IDS } from "../../../constants/wowFood";
import SectionCard from "../shared/SectionCard";
import FoodReagentRow from "./FoodReagentRow";

interface FoodReagentsCardProps {
  reagents: readonly FoodReagent[];
  sources: SourceLookup;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** What goes into one: each ingredient with where to get it. */
export default function FoodReagentsCard({ reagents, sources, faction, zoneId, level }: FoodReagentsCardProps) {
  if (reagents.length === 0) return null;
  return (
    <View testID={FOOD_TEST_IDS.reagents}>
      <SectionCard title={FOOD_MESSAGES.whatYouNeed}>
        {reagents.map((reagent) => (
          <FoodReagentRow faction={faction} key={reagent.id} level={level} reagent={reagent} sources={sources} zoneId={zoneId} />
        ))}
      </SectionCard>
    </View>
  );
}
