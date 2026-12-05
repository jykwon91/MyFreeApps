import type { WowClass } from "@mygamingassistant/api-client/wow/data/classes";
import { classIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MACRO_CLASS_ICON_SIZE } from "../../../constants/wowMacros";
import GameIcon from "../shared/GameIcon";

/** The class the macros under it are for, with its icon. */
export default function MacroClassHeading({ wowClass }: { wowClass: WowClass }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.sm }}>
      <GameIcon icon={classIcon(wowClass.id)} size={MACRO_CLASS_ICON_SIZE} />
      <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
        {wowClass.name}
      </Text>
    </View>
  );
}
