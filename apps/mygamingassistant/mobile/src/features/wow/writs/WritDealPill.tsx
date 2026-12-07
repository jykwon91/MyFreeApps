import type { WritTier } from "@mygamingassistant/api-client/wow/types/writs/writTier";
import { useTheme } from "@platform/mobile";
import Check from "lucide-react-native/icons/check";
import { Text, View } from "react-native";
import { WRITS_MESSAGES, WRITS_TEST_IDS } from "../../../constants/wowWrits";

const ICON_SIZE = 14;

/** "Deal": the writ and its item cost less than the tier's threshold together. Icon and word, never colour alone; read with the threshold. */
export default function WritDealPill({ tier }: { tier: WritTier }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      accessibilityLabel={WRITS_MESSAGES.dealSpoken(tier)}
      accessible
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: radius.md, backgroundColor: colors.muted }}
      testID={WRITS_TEST_IDS.deal}
    >
      <Check color={colors.foreground} size={ICON_SIZE} />
      <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: colors.foreground }}>{WRITS_MESSAGES.deal}</Text>
    </View>
  );
}
