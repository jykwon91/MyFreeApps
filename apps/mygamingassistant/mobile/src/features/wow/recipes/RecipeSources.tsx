import { ITEM_SOURCE_TITLES } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { questsFor } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { itemSectionProvenance } from "@mygamingassistant/api-client/wow/lib/provenance/itemSectionProvenance";
import { ITEM_SOURCE_SECTION, type ItemSourceSection } from "@mygamingassistant/api-client/wow/types/itemPages/itemSourceSection";
import type { ItemSources } from "@mygamingassistant/api-client/wow/types/recipeSources";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { RECIPES_MESSAGES } from "../../../constants/wowRecipes";
import ItemSourceBlock from "../items/ItemSourceBlock";
import ContainerList from "../sources/ContainerList";
import DropSection from "../sources/DropSection";
import VendorList from "../sources/VendorList";
import RecipeQuestRow from "./RecipeQuestRow";

interface RecipeSourcesProps {
  sources: ItemSources;
  faction: PlayerFaction;
  zoneId: number | null;
  level: number | null;
}

/** Every known place a recipe item comes from, in the order a player would try them: buy, quest, fish, open, farm. Each block carries its source tag. */
export default function RecipeSources({ sources, faction, zoneId, level }: RecipeSourcesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const quests = questsFor(sources.quests, faction);
  const blocks: { section: ItemSourceSection; title?: string; body: ReactNode }[] = [];
  if (sources.vendors.length > 0) blocks.push({ section: ITEM_SOURCE_SECTION.vendor, body: <VendorList faction={faction} vendors={sources.vendors} zoneId={zoneId} /> });
  if (quests.length > 0) {
    blocks.push({
      section: ITEM_SOURCE_SECTION.quest,
      body: (
        <View style={{ gap: spacing.xs }}>
          {quests.map((quest) => (
            <RecipeQuestRow faction={faction} key={quest.id} quest={quest} />
          ))}
        </View>
      ),
    });
  }
  if (sources.fishing.length > 0) {
    blocks.push({
      section: ITEM_SOURCE_SECTION.container,
      title: RECIPES_MESSAGES.fishIn,
      body: <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{sources.fishing.join(", ")}.</Text>,
    });
  }
  if (sources.containers.length > 0 || sources.containerDrops.length > 0 || sources.objectSpots.length > 0) {
    blocks.push({ section: ITEM_SOURCE_SECTION.container, body: <ContainerList faction={faction} level={level} sources={sources} zoneId={zoneId} /> });
  }
  if (sources.drop) blocks.push({ section: ITEM_SOURCE_SECTION.drop, body: <DropSection drop={sources.drop} faction={faction} level={level} /> });
  return (
    <View style={{ gap: spacing.md }}>
      {blocks.map(({ section, title, body }, index) => (
        <ItemSourceBlock isRuled={index > 0} key={`${section}-${index}`} tag={itemSectionProvenance(section)} title={title ?? ITEM_SOURCE_TITLES[section]}>
          {body}
        </ItemSourceBlock>
      ))}
    </View>
  );
}
