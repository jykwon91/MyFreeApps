import type { ServerRuleset } from "@mygamingassistant/api-client/wow/types/serverStatus/serverRuleset";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SERVER_STATUS_MESSAGES, STATUS_DOT_SIZE } from "../../../constants/serverStatus";

/** A ruleset and whether it's up: a dot, and the word beside it. */
export default function ServerRulesetRow({ ruleset }: { ruleset: ServerRuleset }) {
  const { colors, spacing, fontSize } = useTheme();
  const dot = ruleset.online ? colors.chartPositive : colors.chartNegative;
  const state = ruleset.online ? SERVER_STATUS_MESSAGES.online : SERVER_STATUS_MESSAGES.offline;
  return (
    <View accessible accessibilityLabel={`${ruleset.name}, ${state}`} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <View style={{ width: STATUS_DOT_SIZE, height: STATUS_DOT_SIZE, borderRadius: STATUS_DOT_SIZE / 2, backgroundColor: dot }} />
      <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{ruleset.name}</Text>
      <Chip label={state} tone={ruleset.online ? "success" : "danger"} />
    </View>
  );
}
