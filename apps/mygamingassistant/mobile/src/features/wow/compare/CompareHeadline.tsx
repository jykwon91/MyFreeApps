import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { compareHeadline } from "@mygamingassistant/api-client/wow/lib/compare/compareHeadline";
import type { CompareResult } from "@mygamingassistant/api-client/wow/scoring/scoreTypes";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { COMPARE_ROW_ICON_SIZE } from "../../../constants/wowCompare";
import GameIcon from "../shared/GameIcon";

interface CompareHeadlineProps {
  result: Pick<CompareResult, "winner">;
  /** The headline's own text style. */
  size: number;
  /** Marks it as the result's heading for a screen reader. */
  isHeading?: boolean;
}

/** "Lionheart Helm is the better pick", with the winner's icon before it when it came from the game files. */
export default function CompareHeadline({ result, size, isHeading = false }: CompareHeadlineProps) {
  const { colors, spacing } = useTheme();
  const icons = useWowIconFile();
  const origin = result.winner?.origin ?? null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      {origin ? <GameIcon icon={icons.status === "ready" ? itemIcon(origin.itemId, icons.data) : null} kind="item" size={COMPARE_ROW_ICON_SIZE} /> : null}
      <Text accessibilityRole={isHeading ? "header" : undefined} style={{ flex: 1, fontSize: size, fontWeight: "600", color: colors.foreground }}>
        {compareHeadline(result)}
      </Text>
    </View>
  );
}
