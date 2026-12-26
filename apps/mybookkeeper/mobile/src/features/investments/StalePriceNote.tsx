import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import { useTheme, useToneColor } from "@platform/mobile";
import { Text, View } from "react-native";

/** Says some prices are over a week old. A note on the page, not a banner: a banner would read itself out on top of the account change that showed it. */
export default function StalePriceNote() {
  const { spacing, radius, fontSize } = useTheme();
  const warning = useToneColor("warning");
  return (
    <View
      style={{ padding: spacing.md, borderRadius: radius.md, borderWidth: 1, backgroundColor: warning?.background, borderColor: warning?.foreground }}
      testID="investments-stale-note"
    >
      <Text style={{ color: warning?.foreground, fontSize: fontSize.sm }}>{MSG.staleHint}</Text>
    </View>
  );
}
