import { CAMP_OBJECTS_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/campObjectsText";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PROFESSION_ICON_SIZE, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import { useWowIconFileContext } from "../shared/wowIconFileContext";
import CampObjectLearn from "./CampObjectLearn";
import CraftReagentLines from "./CraftReagentLines";

interface CampObjectCardProps {
  recipe: CraftRecipe;
  place: CraftPlace;
  professionLabel: string;
}

/** One camp object: name and skill, what it does in the game's words, how to learn it and what it takes. */
export default function CampObjectCard({ recipe, place, professionLabel }: CampObjectCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const label = { fontSize: fontSize.sm, fontWeight: "600" as const, color: colors.mutedForeground };
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={PROFESSIONS_TEST_IDS.campObject}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        {recipe.creates ? <GameIcon icon={icons ? itemIcon(recipe.creates.id, icons) : null} kind="item" size={PROFESSION_ICON_SIZE} /> : null}
        <Text accessibilityRole="header" style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {recipe.name}
        </Text>
        <Chip label={CAMP_OBJECTS_TEXT.skill(recipe.yellow)} />
      </View>
      {recipe.effect ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
          {`${recipe.effect} `}
          <ProvenanceBadge provenance={PROVENANCE.client} />
        </Text>
      ) : null}
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={label}>
          {CAMP_OBJECTS_TEXT.learnLabel}
        </Text>
        <CampObjectLearn learn={recipe.learn} professionLabel={professionLabel} />
      </View>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={label}>
          {CAMP_OBJECTS_TEXT.materialsLabel}
        </Text>
        <CraftReagentLines place={place} priceBook={null} professionLabel={professionLabel} reagents={recipe.reagents} />
      </View>
    </View>
  );
}
