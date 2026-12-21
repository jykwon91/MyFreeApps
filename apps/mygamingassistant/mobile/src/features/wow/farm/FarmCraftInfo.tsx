import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmCraftLead, farmCraftMakes, farmCraftRecipeName } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { FarmCraft } from "@mygamingassistant/api-client/wow/types/farm/farmCraft";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import ArrowDown from "lucide-react-native/icons/arrow-down";
import { Pressable, Text, View } from "react-native";
import { PRESSED_OPACITY } from "../../../constants/wowFade";
import { FARM_CHIP_ICON_SIZE, FARM_MESSAGES, FARM_TEST_IDS } from "../../../constants/wowFarm";
import GameIcon from "../shared/GameIcon";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import RecipeReagents from "../recipes/RecipeReagents";
import Disclosure from "../shared/Disclosure";

interface FarmCraftInfoProps {
  material: FarmMaterial;
  craft: FarmCraft;
  icons: WowIconFile | null;
  /** Brings the section of an ingredient into view. */
  onJump: (itemId: number) => void;
}

/** How the material is crafted; when its ingredients have sections of their own, a button down to each. */
export default function FarmCraftInfo({ material, craft, icons, onJump }: FarmCraftInfoProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const recipeName = farmCraftRecipeName(material, craft);
  const makes = farmCraftMakes(craft).trim();
  const how = (
    <View style={{ gap: spacing.xs }}>
      {recipeName ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{recipeName}</Text> : null}
      <RecipeReagents icons={icons} reagents={craft.reagents} />
      {makes ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{makes}</Text> : null}
    </View>
  );
  return (
    <View style={{ gap: spacing.sm }} testID={FARM_TEST_IDS.craft}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{farmCraftLead(craft)}.</Text>
        <ProvenanceBadge provenance={PROVENANCE.client} />
      </View>
      {material.expanded ? (
        <>
          {how}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {craft.reagents.map((reagent) => (
              <Pressable
                accessibilityLabel={FARM_MESSAGES.goToIngredient(reagent.name)}
                accessibilityRole="button"
                key={reagent.id}
                onPress={() => onJump(reagent.id)}
                style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder, backgroundColor: colors.card, opacity: pressed ? PRESSED_OPACITY : 1 })}
              >
                <ArrowDown color={colors.primary} size={fontSize.md} />
                <GameIcon icon={icons ? itemIcon(reagent.id, icons) : null} kind="item" size={FARM_CHIP_ICON_SIZE} />
                <Text style={{ flexShrink: 1, fontSize: fontSize.sm, color: colors.primary }}>{reagent.name}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <Disclosure label={FARM_MESSAGES.whatGoesIn}>{how}</Disclosure>
      )}
      {material.loop ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FARM_TEXT.loop}</Text> : null}
    </View>
  );
}
