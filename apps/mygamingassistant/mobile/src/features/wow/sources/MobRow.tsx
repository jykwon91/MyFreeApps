import { describeMob } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { DropMob } from "@mygamingassistant/api-client/wow/types/recipeSources";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import DirectionsLink from "../shared/DirectionsLink";
import SourceRowFrame from "./SourceRowFrame";
import SpotLine from "./SpotLine";

interface MobRowProps {
  mob: Pick<DropMob, "name" | "minLevel" | "maxLevel" | "chance" | "spot">;
  /** e.g. "Horde territory": the spot is on the other faction's ground. */
  warning?: string;
  /** e.g. "Too high for level 20", shown after the chance. */
  note?: string;
}

/** "Goretusk (level 14–15) · 39.2%", where its biggest pack is, and Directions there. */
export default function MobRow({ mob, warning = "", note = "" }: MobRowProps) {
  const { colors, fontSize } = useTheme();
  return (
    <SourceRowFrame>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        {describeMob(mob)}
        {note ? <Text style={{ color: colors.mutedForeground }}> · {note}</Text> : null}
      </Text>
      {mob.spot ? <SpotLine spot={mob.spot} warning={warning} /> : null}
      {mob.spot ? <DirectionsLink name={mob.name} spot={mob.spot} /> : null}
    </SourceRowFrame>
  );
}
