import { formatRecipeCount, formatSkill, guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CharacterProfession } from "@mygamingassistant/api-client/wow/types/character/characterProfession";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { ProgressBar, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_ITEM_ICON_SIZE } from "../../../../constants/wowCharacter";
import GameIcon from "../../shared/GameIcon";

interface CharacterProfessionSkillProps {
  profession: CharacterProfession;
  /** Null until the icon map is here: the empty frame holds the place. */
  iconFile: WowIconFile | null;
  /** Says how many recipes it knows, for a card that opens to list them. */
  listsRecipes: boolean;
}

/** A profession's icon and name, its skill out of its rank's cap and a bar. The bar only backs up the number. */
export default function CharacterProfessionSkill({ profession, iconFile, listsRecipes }: CharacterProfessionSkillProps) {
  const { colors, spacing, fontSize } = useTheme();
  const guide = guideProfession(profession.id);
  const icon = guide && iconFile ? professionIcon(guide, iconFile) : null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <GameIcon icon={icon} kind="profession" size={CHARACTER_ITEM_ICON_SIZE} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.md }}>
          <Text style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{profession.name}</Text>
          <Text style={{ fontSize: fontSize.md, fontVariant: ["tabular-nums"], color: colors.foreground }}>{formatSkill(profession)}</Text>
        </View>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <ProgressBar accessibilityLabel={profession.name} completed={profession.skill} total={profession.max_skill} valueText={formatSkill(profession)} />
        </View>
        {listsRecipes ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{formatRecipeCount(profession.recipes.length)}</Text> : null}
      </View>
    </View>
  );
}
