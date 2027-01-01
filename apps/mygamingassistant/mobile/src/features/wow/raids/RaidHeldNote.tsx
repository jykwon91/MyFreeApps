import { guildWaitText } from "@mygamingassistant/api-client/wow/lib/guild/guildWait";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { RAID_MESSAGES, RAID_TEST_IDS } from "../../../constants/wowRaid";

/** Reads are held back after "too many requests", with no raid yet: how long until they start again by themselves. */
export default function RaidHeldNote({ msLeft }: { msLeft: number }) {
  const { colors, fontSize } = useTheme();
  return (
    <Text style={{ fontSize: fontSize.md, color: colors.foreground }} testID={RAID_TEST_IDS.held}>
      {RAID_MESSAGES.held(guildWaitText(msLeft))}
    </Text>
  );
}
