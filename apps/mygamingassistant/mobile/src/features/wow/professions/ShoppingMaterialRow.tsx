import { matLineSummary } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { ShoppingLine } from "@mygamingassistant/api-client/wow/types/crafting";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE } from "../../../constants/wowCharacter";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS, PROFESSION_CHIP_ICON_SIZE } from "../../../constants/wowProfessions";
import { shoppingLineDetail, shoppingLineTitle } from "../../../utils/shoppingLineText";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";
import MaterialSources from "./MaterialSources";

interface ShoppingMaterialRowProps {
  line: ShoppingLine;
  place: CraftPlace;
  professionLabel: string;
  /** Copper for the whole line; undefined = no auction price. Absent when there are no prices at all. */
  costOf: ((line: ShoppingLine) => number | undefined) | undefined;
}

/** A material with the easiest way to get it under its name; opens to every source. */
export default function ShoppingMaterialRow({ line, place, professionLabel, costOf }: ShoppingMaterialRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const [isOpen, setIsOpen] = useState(false);
  const summary = matLineSummary(line.id, place, professionLabel);
  const detail = shoppingLineDetail(line, costOf);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View testID={`${PROFESSIONS_TEST_IDS.material}-${line.id}`}>
      <Pressable
        accessibilityLabel={PROFESSIONS_MESSAGES.materialActionLabel([shoppingLineTitle(line), detail].filter(Boolean).join(" "), summary)}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen(!isOpen)}
        style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs }}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <GameIcon icon={icons ? itemIcon(line.id, icons) : null} kind="item" size={PROFESSION_CHIP_ICON_SIZE} />
        </View>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flex: 1 }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{shoppingLineTitle(line)}</Text>
          {detail ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{detail}</Text> : null}
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{summary}</Text>
        </View>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />
        </View>
      </Pressable>
      {isOpen ? (
        <View style={{ paddingTop: spacing.sm, paddingBottom: spacing.md, paddingLeft: spacing.md }}>
          <MaterialSources itemId={line.id} place={place} professionLabel={professionLabel} />
        </View>
      ) : null}
    </View>
  );
}
