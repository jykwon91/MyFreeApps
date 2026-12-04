import { RACIAL_STATUS, RACIAL_STATUS_LABEL } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import type { RacialStatus } from "@mygamingassistant/api-client/wow/types/races/racialStatus";
import { Chip, useTheme } from "@platform/mobile";
import { Text } from "react-native";

/** How a racial compares with Classic. What changed gets a chip; "Same as Classic" stays quiet, as on the website. */
export default function RacialStatusLabel({ status }: { status: RacialStatus }) {
  const { colors, fontSize } = useTheme();
  if (status === RACIAL_STATUS.unchanged) {
    return <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{RACIAL_STATUS_LABEL[status]}</Text>;
  }
  return <Chip label={RACIAL_STATUS_LABEL[status]} />;
}
