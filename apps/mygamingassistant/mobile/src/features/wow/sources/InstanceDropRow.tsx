import { ITEM_SOURCES_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemSourcesCopy";
import { instanceDropText, instanceLevelText } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import type { InstanceDrop } from "@mygamingassistant/api-client/wow/types/itemPages/instanceDrop";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import SourceRowFrame from "./SourceRowFrame";

/** "Emperor Dagran Thaurissan · boss, level 59 · 19.8%", in Blackrock Depths. The instance isn't a link until dungeons have pages. */
export default function InstanceDropRow({ drop }: { drop: InstanceDrop }) {
  const { colors, fontSize } = useTheme();
  return (
    <SourceRowFrame>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{instanceDropText(drop)}</Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_SOURCES_COPY.inInstance(drop.instance.name, instanceLevelText(drop.instance))}</Text>
    </SourceRowFrame>
  );
}
