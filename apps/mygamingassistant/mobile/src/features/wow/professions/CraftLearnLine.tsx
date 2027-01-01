import { itemSkillText, learnText } from "@mygamingassistant/api-client/wow/crafting/learnText";
import { hasSources, unknownSource } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { LearnAt } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import FoodSourceList from "../food/FoodSourceList";
import Disclosure from "../shared/Disclosure";
import RecipeBuyLines from "./RecipeBuyLines";

interface CraftLearnLineProps {
  learn: LearnAt;
  professionLabel: string;
  place: CraftPlace;
}

/** How to learn a route recipe; a Pattern / Formula shows the nearest vendor to buy it from, and opens to every place it is sold or dropped. */
export default function CraftLearnLine({ learn, professionLabel, place }: CraftLearnLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (learn.kind !== "item") return <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{learnText(learn, professionLabel)}</Text>;
  const sources = place.sources.recipe(learn.itemId);
  return (
    <View style={{ gap: spacing.xs }}>
      <RecipeBuyLines buys={[{ itemId: learn.itemId, name: learn.item, sources }]} place={place.vendors} />
      <Disclosure label={`${learn.item} (${itemSkillText(learn)})`}>
        {hasSources(sources) ? (
          <FoodSourceList faction={place.faction} level={place.level} sources={sources} zoneId={place.zoneId} />
        ) : (
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{unknownSource(learn.itemId, "it")}</Text>
        )}
      </Disclosure>
    </View>
  );
}
