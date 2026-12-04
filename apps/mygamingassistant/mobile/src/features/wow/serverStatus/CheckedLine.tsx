import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { WowRegion } from "@mygamingassistant/api-client/wow/types/wowRegion";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHECKED_TICK_MS, SERVER_STATUS_MESSAGES } from "../../../constants/serverStatus";
import BlizzardLink from "./BlizzardLink";

interface CheckedLineProps {
  checkedAt: string;
  region: WowRegion;
}

/** "Checked 2 minutes ago · Source: Blizzard". The clock ticks so the age stays true between requests. */
export default function CheckedLine({ checkedAt, region }: CheckedLineProps) {
  const { colors, fontSize } = useTheme();
  useNow(CHECKED_TICK_MS);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{SERVER_STATUS_MESSAGES.checked(relativeTime(checkedAt))}</Text>
      <BlizzardLink accessibilityLabel={SERVER_STATUS_MESSAGES.sourceLinkLabel} label={SERVER_STATUS_MESSAGES.sourceLink} region={region} />
    </View>
  );
}
