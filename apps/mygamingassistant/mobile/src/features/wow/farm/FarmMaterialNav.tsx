import { FARM_METHOD_LABEL, FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmChipLabel } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import { farmMethod } from "@mygamingassistant/api-client/wow/lib/farm/farmVerdict";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { FarmMaterial } from "@mygamingassistant/api-client/wow/types/farm/farmMaterial";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, ScrollView, Text, View } from "react-native";
import { PRESSED_OPACITY } from "../../../constants/wowFade";
import { FARM_CHIP_ICON_SIZE, FARM_MESSAGES, FARM_TEST_IDS } from "../../../constants/wowFarm";
import GameIcon from "../shared/GameIcon";

interface FarmMaterialNavProps {
  materials: readonly FarmMaterial[];
  faction: PlayerFaction;
  icons: WowIconFile | null;
  onJump: (itemId: number) => void;
}

/** One chip per material, with how to get it, in one row that slides sideways; a tap brings its section to the top. */
export default function FarmMaterialNav({ materials, faction, icons, onJump }: FarmMaterialNavProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {FARM_TEXT.jumpLabel}
      </Text>
      <ScrollView
        contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
        horizontal
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -spacing.lg }}
        testID={FARM_TEST_IDS.nav}
      >
        {materials.map((material) => {
          const label = farmChipLabel(material);
          const method = FARM_METHOD_LABEL[farmMethod(material, faction)];
          return (
            <Pressable
              accessibilityHint={FARM_MESSAGES.jumpHint}
              accessibilityLabel={FARM_MESSAGES.jumpTo(label, method)}
              accessibilityRole="button"
              key={material.id}
              onPress={() => onJump(material.id)}
              style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder, backgroundColor: colors.card, opacity: pressed ? PRESSED_OPACITY : 1 })}
              testID={FARM_TEST_IDS.navChip}
            >
              <GameIcon icon={icons ? itemIcon(material.id, icons) : null} kind="item" size={FARM_CHIP_ICON_SIZE} />
              <View>
                <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{label}</Text>
                <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{method}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
